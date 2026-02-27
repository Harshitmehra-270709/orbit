import { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Filler
);

function getWeekDates() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));

    const dates = [];
    for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        dates.push(d);
    }
    return dates;
}

export default function ProductivityChart({ user, refreshKey }) {
    const [weeklyData, setWeeklyData] = useState([0, 0, 0, 0, 0, 0, 0]);
    const [overallPercent, setOverallPercent] = useState(0);
    const [trend, setTrend] = useState(0);
    const chartRef = useRef(null);

    const weekDates = getWeekDates();
    const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

    useEffect(() => {
        fetchProductivityData();
    }, [refreshKey]);

    const fetchProductivityData = async () => {
        const startDate = weekDates[0].toISOString().split('T')[0];
        const endDate = weekDates[6].toISOString().split('T')[0];

        // Get total habits
        const { data: habits } = await supabase
            .from('habits')
            .select('id')
            .eq('user_id', user.id);

        if (!habits || habits.length === 0) {
            setWeeklyData([0, 0, 0, 0, 0, 0, 0]);
            setOverallPercent(0);
            return;
        }

        // Get logs for this week
        const { data: logs } = await supabase
            .from('habit_logs')
            .select('*')
            .eq('user_id', user.id)
            .eq('completed', true)
            .gte('date', startDate)
            .lte('date', endDate);

        const totalHabits = habits.length;
        const dailyCompletion = weekDates.map((date) => {
            const dateStr = date.toISOString().split('T')[0];
            const completedCount = logs
                ? logs.filter((l) => l.date === dateStr).length
                : 0;
            return totalHabits > 0
                ? Math.round((completedCount / totalHabits) * 100)
                : 0;
        });

        setWeeklyData(dailyCompletion);

        const totalCompleted = logs ? logs.length : 0;
        const totalPossible = totalHabits * 7;
        const percent = totalPossible > 0
            ? Math.round((totalCompleted / totalPossible) * 100)
            : 0;
        setOverallPercent(percent);

        // Calculate trend (compare first half vs second half of week)
        const firstHalf = dailyCompletion.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
        const secondHalf = dailyCompletion.slice(3).filter(v => v > 0);
        if (secondHalf.length > 0) {
            const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
            setTrend(Math.round(avgSecond - firstHalf));
        }
    };

    const data = {
        labels,
        datasets: [
            {
                data: weeklyData,
                borderColor: '#1a1a2e',
                backgroundColor: (context) => {
                    const ctx = context.chart.ctx;
                    const gradient = ctx.createLinearGradient(0, 0, 0, 250);
                    gradient.addColorStop(0, 'rgba(26, 26, 46, 0.15)');
                    gradient.addColorStop(1, 'rgba(26, 26, 46, 0.01)');
                    return gradient;
                },
                borderWidth: 2.5,
                fill: true,
                tension: 0.4,
                pointRadius: 6,
                pointBackgroundColor: '#fff',
                pointBorderColor: '#1a1a2e',
                pointBorderWidth: 2,
                pointHoverRadius: 8,
            },
        ],
    };

    const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#1a1a2e',
                titleColor: '#fff',
                bodyColor: '#fff',
                padding: 12,
                cornerRadius: 8,
                callbacks: {
                    label: (context) => `${context.parsed.y}% completed`,
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                border: { display: false },
                ticks: {
                    color: '#999',
                    font: { size: 11, family: 'Inter' },
                },
            },
            y: {
                min: 0,
                max: 100,
                grid: { color: 'rgba(0,0,0,0.04)' },
                border: { display: false },
                ticks: {
                    display: false,
                },
            },
        },
        interaction: {
            intersect: false,
            mode: 'index',
        },
    };

    return (
        <div className="card productivity-chart">
            <div className="chart-header">
                <div>
                    <h3 className="chart-title">Productivity</h3>
                    <p className="chart-subtitle">Weekly overview</p>
                </div>
                <div className="chart-stat">
                    <span className="stat-value">{overallPercent}</span>
                    <span className="stat-percent">%</span>
                    {trend !== 0 && (
                        <span className={`stat-trend ${trend > 0 ? 'up' : 'down'}`}>
                            {trend > 0 ? '▲' : '▼'} {Math.abs(trend)}%
                        </span>
                    )}
                </div>
            </div>
            <div className="chart-container">
                <Line ref={chartRef} data={data} options={options} />
            </div>
        </div>
    );
}
