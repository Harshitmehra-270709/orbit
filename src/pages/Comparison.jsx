import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import Navbar from '../components/Navbar';
import { Link } from 'react-router-dom';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Title,
    Tooltip,
    Filler,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';

ChartJS.register(
    CategoryScale, LinearScale, PointElement, LineElement,
    BarElement, Title, Tooltip, Filler
);

export default function Comparison({ user }) {
    const [timeRange, setTimeRange] = useState(30);
    const [partners, setPartners] = useState([]);
    const [selectedPartner, setSelectedPartner] = useState(null);
    const [loading, setLoading] = useState(true);

    // My data
    const [habits, setHabits] = useState([]);
    const [allLogs, setAllLogs] = useState([]);

    // Partner data
    const [partnerHabits, setPartnerHabits] = useState([]);
    const [partnerLogs, setPartnerLogs] = useState([]);

    useEffect(() => {
        fetchPartners();
    }, []);

    // When timeRange changes or we load initially, fetch my data
    useEffect(() => {
        fetchMyData();
    }, [timeRange]);

    // When timeRange or selectedPartner changes, fetch partner data
    useEffect(() => {
        if (selectedPartner) {
            fetchPartnerData();
        } else {
            setPartnerHabits([]);
            setPartnerLogs([]);
        }
    }, [selectedPartner, timeRange]);

    const fetchPartners = async () => {
        setLoading(true);
        const { data } = await supabase
            .from('partnerships')
            .select('*')
            .eq('status', 'accepted')
            .or(`requester_id.eq.${user.id},partner_id.eq.${user.id}`);

        if (data && data.length > 0) {
            const partnerIds = data.map(p => p.requester_id === user.id ? p.partner_id : p.requester_id).filter(Boolean);
            const { data: profiles } = await supabase.from('profiles').select('*').in('id', partnerIds);

            // Deduplicate partners by unique ID
            const uniquePartners = [];
            const seenIds = new Set();

            data.forEach(p => {
                const pid = p.requester_id === user.id ? p.partner_id : p.requester_id;
                if (!seenIds.has(pid)) {
                    seenIds.add(pid);
                    const profile = profiles?.find(pr => pr.id === pid);
                    uniquePartners.push({
                        id: pid,
                        name: profile?.display_name || p.partner_email,
                        email: profile?.email || p.partner_email
                    });
                }
            });

            setPartners(uniquePartners);
            if (uniquePartners.length > 0 && !selectedPartner) {
                // Auto-select first partner if none selected
                setSelectedPartner(uniquePartners[0].id);
            }
        }
        setLoading(false);
    };

    const fetchMyData = async () => {
        const today = new Date();
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - timeRange);

        const [habitsRes, logsRes] = await Promise.all([
            supabase.from('habits').select('*').eq('user_id', user.id).order('created_at'),
            supabase.from('habit_logs').select('*').eq('user_id', user.id).eq('completed', true)
                .gte('date', startDate.toISOString().split('T')[0])
                .lte('date', today.toISOString().split('T')[0]),
        ]);

        setHabits(habitsRes.data || []);
        setAllLogs(logsRes.data || []);
    };

    const fetchPartnerData = async () => {
        const today = new Date();
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - timeRange);

        const [habitsRes, logsRes] = await Promise.all([
            supabase.from('habits').select('*').eq('user_id', selectedPartner).order('created_at'),
            supabase.from('habit_logs').select('*').eq('user_id', selectedPartner).eq('completed', true)
                .gte('date', startDate.toISOString().split('T')[0])
                .lte('date', today.toISOString().split('T')[0]),
        ]);

        setPartnerHabits(habitsRes.data || []);
        setPartnerLogs(logsRes.data || []);
    };

    // ── Stat helpers ──
    const calcCompletionRate = (habitsList, logs) => {
        if (habitsList.length === 0) return 0;
        const possibleTotal = habitsList.length * timeRange;
        return possibleTotal > 0 ? Math.round((logs.length / possibleTotal) * 100) : 0;
    };

    const calcCurrentStreak = (logs) => {
        if (logs.length === 0) return 0;
        let streak = 0;
        const today = new Date();
        const dates = new Set(logs.map(l => l.date));
        for (let i = 0; i < 365; i++) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            if (dates.has(d.toISOString().split('T')[0])) {
                streak++;
            } else if (i > 0) {
                break;
            }
        }
        return streak;
    };

    const calcBestStreak = (logs) => {
        if (logs.length === 0) return 0;
        const dates = [...new Set(logs.map(l => l.date))].sort();
        let best = 1, current = 1;
        for (let i = 1; i < dates.length; i++) {
            const diff = (new Date(dates[i] + 'T00:00:00') - new Date(dates[i - 1] + 'T00:00:00')) / 86400000;
            if (diff === 1) { current++; best = Math.max(best, current); }
            else { current = 1; }
        }
        return Math.max(best, current);
    };

    const calcTodayDone = (habitsList, logs) => {
        const todayStr = new Date().toISOString().split('T')[0];
        return logs.filter(l => l.date === todayStr).length;
    };

    // My stats
    const myRate = calcCompletionRate(habits, allLogs);
    const myStreak = calcCurrentStreak(allLogs);
    const myBest = calcBestStreak(allLogs);
    const myToday = calcTodayDone(habits, allLogs);

    // Partner stats
    const pRate = selectedPartner ? calcCompletionRate(partnerHabits, partnerLogs) : 0;
    const pStreak = selectedPartner ? calcCurrentStreak(partnerLogs) : 0;
    const pBest = selectedPartner ? calcBestStreak(partnerLogs) : 0;
    const pToday = selectedPartner ? calcTodayDone(partnerHabits, partnerLogs) : 0;

    const partnerInfo = partners.find(p => p.id === selectedPartner);

    // ── Daily Trend Chart (overlaid comparison) ──
    const getDailyTrendData = () => {
        const labels = [];
        const myData = [];
        const pData = [];
        const today = new Date();

        for (let i = timeRange - 1; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];

            labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

            const myDayLogs = allLogs.filter(l => l.date === dateStr).length;
            myData.push(habits.length > 0 ? Math.round((myDayLogs / habits.length) * 100) : 0);

            if (selectedPartner) {
                const pDayLogs = partnerLogs.filter(l => l.date === dateStr).length;
                pData.push(partnerHabits.length > 0 ? Math.round((pDayLogs / partnerHabits.length) * 100) : 0);
            }
        }

        const datasets = [{
            label: 'You',
            data: myData,
            borderColor: '#4f8cff',
            backgroundColor: (ctx) => {
                const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 300);
                g.addColorStop(0, 'rgba(79, 140, 255, 0.2)');
                g.addColorStop(1, 'rgba(79, 140, 255, 0.01)');
                return g;
            },
            borderWidth: 2.5,
            fill: true,
            tension: 0.4,
            pointRadius: timeRange <= 7 ? 6 : timeRange <= 14 ? 4 : 0,
            pointBackgroundColor: '#fff',
            pointBorderColor: '#4f8cff',
            pointBorderWidth: 2,
            pointHoverRadius: 6,
        }];

        if (selectedPartner && pData.length > 0) {
            datasets.push({
                label: partnerInfo?.name || 'Partner',
                data: pData,
                borderColor: '#a855f7',
                backgroundColor: (ctx) => {
                    const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 300);
                    g.addColorStop(0, 'rgba(168, 85, 247, 0.15)');
                    g.addColorStop(1, 'rgba(168, 85, 247, 0.01)');
                    return g;
                },
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: timeRange <= 7 ? 6 : timeRange <= 14 ? 4 : 0,
                pointBackgroundColor: '#fff',
                pointBorderColor: '#a855f7',
                pointBorderWidth: 2,
                pointHoverRadius: 6,
                borderDash: [6, 3],
            });
        }

        return { labels, datasets };
    };

    const trendOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: true, position: 'top', labels: { font: { size: 12, family: 'Inter' }, usePointStyle: true, padding: 20 } },
            tooltip: {
                backgroundColor: '#1a1a2e',
                padding: 12,
                cornerRadius: 8,
                callbacks: { label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}%` },
            },
        },
        scales: {
            x: { grid: { display: false }, border: { display: false }, ticks: { color: '#999', font: { size: 10, family: 'Inter' }, maxTicksLimit: 10 } },
            y: { min: 0, max: 100, grid: { color: 'rgba(0,0,0,0.04)' }, border: { display: false }, ticks: { display: false } },
        },
        interaction: { intersect: false, mode: 'index' },
    };

    return (
        <div className="dashboard-page">
            <Navbar user={user} />
            <main className="dashboard-main">
                <div className="page-header">
                    <div>
                        <h1 className="page-title">Partner Comparison</h1>
                        <p className="page-subtitle">Track your progress head-to-head</p>
                    </div>
                    <div className="page-header-right">
                        {partners.length > 0 && (
                            <select
                                className="select partner-select"
                                value={selectedPartner || ''}
                                onChange={(e) => setSelectedPartner(e.target.value || null)}
                            >
                                {partners.map(p => (
                                    <option key={p.id} value={p.id}>vs {p.name}</option>
                                ))}
                            </select>
                        )}
                        <div className="time-range-selector">
                            {[7, 14, 30].map(d => (
                                <button
                                    key={d}
                                    className={`range-btn ${timeRange === d ? 'active' : ''}`}
                                    onClick={() => setTimeRange(d)}
                                >
                                    {d}d
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="loading-skeleton">
                        <div className="skeleton-row" style={{ height: 120 }} />
                        <div className="skeleton-row" style={{ height: 300 }} />
                    </div>
                ) : partners.length === 0 ? (
                    <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
                        <div style={{ fontSize: '48px', marginBottom: '16px' }}>🤝</div>
                        <h3 style={{ fontSize: '20px', marginBottom: '8px' }}>Compare with Friends</h3>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>
                            You don't have any accountability partners yet. Invite a friend from the Dashboard to start comparing stats!
                        </p>
                        <Link to="/" className="btn-primary" style={{ display: 'inline-block', textDecoration: 'none' }}>
                            Go to Dashboard
                        </Link>
                    </div>
                ) : !selectedPartner ? (
                    <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
                        <p style={{ color: 'var(--text-muted)' }}>Select a partner from the dropdown above to view comparisons.</p>
                    </div>
                ) : (
                    <>
                        <div className="comparison-stats">
                            <div className="comparison-header">
                                <span className="comparison-label you">You</span>
                                <span className="comparison-vs">vs</span>
                                <span className="comparison-label partner">{partnerInfo?.name}</span>
                            </div>
                            <div className="stats-grid">
                                <div className="stat-card comparison">
                                    <div className="stat-card-icon blue">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
                                    </div>
                                    <div className="stat-comparison-stack">
                                        <div className={`stat-comparison-item you ${myRate >= pRate ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">You</span>
                                            <span className="stat-comparison-value">{myRate}%</span>
                                        </div>
                                        <div className={`stat-comparison-item partner ${pRate >= myRate ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">{partnerInfo?.name}</span>
                                            <span className="stat-comparison-value">{pRate}%</span>
                                        </div>
                                    </div>
                                    <div className="stat-card-label">Completion Rate</div>
                                </div>

                                <div className="stat-card comparison">
                                    <div className="stat-card-icon orange">🔥</div>
                                    <div className="stat-comparison-stack">
                                        <div className={`stat-comparison-item you ${myStreak >= pStreak && myStreak > 0 ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">You</span>
                                            <span className="stat-comparison-value">{myStreak}</span>
                                        </div>
                                        <div className={`stat-comparison-item partner ${pStreak >= myStreak && pStreak > 0 ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">{partnerInfo?.name}</span>
                                            <span className="stat-comparison-value">{pStreak}</span>
                                        </div>
                                    </div>
                                    <div className="stat-card-label">Current Streak</div>
                                </div>

                                <div className="stat-card comparison">
                                    <div className="stat-card-icon purple">🏆</div>
                                    <div className="stat-comparison-stack">
                                        <div className={`stat-comparison-item you ${myBest >= pBest && myBest > 0 ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">You</span>
                                            <span className="stat-comparison-value">{myBest}</span>
                                        </div>
                                        <div className={`stat-comparison-item partner ${pBest >= myBest && pBest > 0 ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">{partnerInfo?.name}</span>
                                            <span className="stat-comparison-value">{pBest}</span>
                                        </div>
                                    </div>
                                    <div className="stat-card-label">Best Streak</div>
                                </div>

                                <div className="stat-card comparison">
                                    <div className="stat-card-icon green">✅</div>
                                    <div className="stat-comparison-stack">
                                        <div className={`stat-comparison-item you ${myToday >= pToday ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">You</span>
                                            <span className="stat-comparison-value">{myToday}/{habits.length}</span>
                                        </div>
                                        <div className={`stat-comparison-item partner ${pToday >= myToday ? 'winner' : ''}`}>
                                            <span className="stat-comparison-name">{partnerInfo?.name}</span>
                                            <span className="stat-comparison-value">{pToday}/{partnerHabits.length}</span>
                                        </div>
                                    </div>
                                    <div className="stat-card-label">Done Today</div>
                                </div>
                            </div>
                        </div>

                        <div className="analytics-grid" style={{ gridTemplateColumns: '1fr' }}>
                            <div className="card analytics-card wide">
                                <div className="card-header-sm">
                                    <h3>Head-to-Head Trend</h3>
                                    <span className="chart-badge">{timeRange} days</span>
                                </div>
                                <div className="chart-container" style={{ height: 340 }}>
                                    <Line data={getDailyTrendData()} options={trendOptions} />
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}
