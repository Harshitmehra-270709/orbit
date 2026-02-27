import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import Navbar from '../components/Navbar';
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
    ArcElement,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(
    CategoryScale, LinearScale, PointElement, LineElement,
    BarElement, Title, Tooltip, Filler, ArcElement
);

export default function Analytics({ user }) {
    const [habits, setHabits] = useState([]);
    const [allLogs, setAllLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [timeRange, setTimeRange] = useState(30);

    useEffect(() => {
        fetchData();
    }, [timeRange]);

    const fetchData = async () => {
        setLoading(true);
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
        setLoading(false);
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

    // ── Daily Trend Chart ──
    const getDailyTrendData = () => {
        const labels = [];
        const myData = [];
        const today = new Date();

        for (let i = timeRange - 1; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];

            labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));

            const myDayLogs = allLogs.filter(l => l.date === dateStr).length;
            myData.push(habits.length > 0 ? Math.round((myDayLogs / habits.length) * 100) : 0);
        }

        const datasets = [{
            label: 'Completion',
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

        return { labels, datasets };
    };

    const trendOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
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

    // ── Per-Habit Bar Chart ──
    const getPerHabitData = () => {
        const labels = habits.map(h => h.name);
        const data = habits.map(h => {
            const habitLogs = allLogs.filter(l => l.habit_id === h.id).length;
            return timeRange > 0 ? Math.round((habitLogs / timeRange) * 100) : 0;
        });
        const colors = ['#4f8cff', '#ff6b6b', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1'];
        return { labels, datasets: [{ data, backgroundColor: habits.map((_, i) => colors[i % colors.length] + '20'), borderColor: habits.map((_, i) => colors[i % colors.length]), borderWidth: 2, borderRadius: 8 }] };
    };

    const barOptions = {
        responsive: true, maintainAspectRatio: false, indexAxis: 'y',
        plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1a1a2e', padding: 12, cornerRadius: 8, callbacks: { label: (ctx) => `${ctx.parsed.x}%` } } },
        scales: { x: { min: 0, max: 100, grid: { color: 'rgba(0,0,0,0.04)' }, border: { display: false }, ticks: { color: '#999', font: { size: 10, family: 'Inter' }, callback: (v) => v + '%' } }, y: { grid: { display: false }, border: { display: false }, ticks: { color: '#1a1a2e', font: { size: 12, family: 'Inter', weight: 500 } } } },
    };

    // ── Activity Heatmap ──
    const getHeatmapData = () => {
        const days = [];
        const today = new Date();
        for (let i = timeRange - 1; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(today.getDate() - i);
            const dateStr = d.toISOString().split('T')[0];
            const count = allLogs.filter(l => l.date === dateStr).length;
            days.push({
                date: d, dateStr, count,
                level: habits.length === 0 ? 0 : count === 0 ? 0 : count < habits.length * 0.33 ? 1 : count < habits.length * 0.66 ? 2 : count < habits.length ? 3 : 4,
            });
        }
        return days;
    };

    // ── Completion Doughnut ──
    const getDoughnutData = () => ({
        datasets: [{ data: [myRate, 100 - myRate], backgroundColor: ['#4f8cff', 'rgba(79, 140, 255, 0.08)'], borderWidth: 0, cutout: '78%' }],
    });

    const heatmapDays = getHeatmapData();

    return (
        <div className="dashboard-page">
            <Navbar user={user} />
            <main className="dashboard-main">
                <div className="page-header">
                    <div>
                        <h1 className="page-title">Analytics</h1>
                        <p className="page-subtitle">Your personal productivity insights</p>
                    </div>
                    <div className="page-header-right">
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
                ) : (
                    <>
                        <div className="stats-grid">
                            <div className="stat-card">
                                <div className="stat-card-icon blue">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
                                </div>
                                <div className="stat-card-value">{myRate}%</div>
                                <div className="stat-card-label">Completion Rate</div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-card-icon orange">🔥</div>
                                <div className="stat-card-value">{myStreak}</div>
                                <div className="stat-card-label">Current Streak</div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-card-icon purple">🏆</div>
                                <div className="stat-card-value">{myBest}</div>
                                <div className="stat-card-label">Best Streak</div>
                            </div>
                            <div className="stat-card">
                                <div className="stat-card-icon green">✅</div>
                                <div className="stat-card-value">{myToday}/{habits.length}</div>
                                <div className="stat-card-label">Done Today</div>
                            </div>
                        </div>

                        {/* Charts Grid */}
                        <div className="analytics-grid">
                            <div className="card analytics-card wide">
                                <div className="card-header-sm">
                                    <h3>Completion Trend</h3>
                                    <span className="chart-badge">{timeRange} days</span>
                                </div>
                                <div className="chart-container" style={{ height: 260 }}>
                                    <Line data={getDailyTrendData()} options={trendOptions} />
                                </div>
                            </div>

                            <div className="card analytics-card">
                                <div className="card-header-sm">
                                    <h3>Overall</h3>
                                </div>
                                <div className="doughnut-wrapper">
                                    <Doughnut data={getDoughnutData()} options={{
                                        responsive: true, maintainAspectRatio: false,
                                        plugins: { legend: { display: false }, tooltip: { enabled: false } },
                                    }} />
                                    <div className="doughnut-center">
                                        <span className="doughnut-value">{myRate}</span>
                                        <span className="doughnut-unit">%</span>
                                    </div>
                                </div>
                            </div>

                            {habits.length > 0 && (
                                <div className="card analytics-card wide">
                                    <div className="card-header-sm">
                                        <h3>Per Habit</h3>
                                        <span className="chart-badge">{habits.length} habits</span>
                                    </div>
                                    <div className="chart-container" style={{ height: Math.max(150, habits.length * 44) }}>
                                        <Bar data={getPerHabitData()} options={barOptions} />
                                    </div>
                                </div>
                            )}

                            <div className="card analytics-card">
                                <div className="card-header-sm">
                                    <h3>Activity</h3>
                                </div>
                                <div className="heatmap-grid">
                                    {heatmapDays.map((day) => (
                                        <div
                                            key={day.dateStr}
                                            className={`heatmap-cell level-${day.level}`}
                                            title={`${day.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${day.count} habits`}
                                        />
                                    ))}
                                </div>
                                <div className="heatmap-legend">
                                    <span className="heatmap-label">Less</span>
                                    {[0, 1, 2, 3, 4].map(l => (
                                        <div key={l} className={`heatmap-cell level-${l} legend`} />
                                    ))}
                                    <span className="heatmap-label">More</span>
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}
