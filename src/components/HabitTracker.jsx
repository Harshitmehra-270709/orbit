import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

const ICONS = ['💧', '📖', '🏋️', '🧘', '✍️', '🎯', '💤', '🥗', '🎵', '💻'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LABELS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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

function formatDateShort(date) {
    return DAY_LABELS_SHORT[date.getDay()] + ' ' + date.getDate();
}

function formatDateISO(date) {
    // Prevent `.toISOString()` UTC shift jumping back a day depending on local timezone
    const offset = date.getTimezoneOffset();
    const tailoredDate = new Date(date.getTime() - (offset * 60 * 1000));
    return tailoredDate.toISOString().split('T')[0];
}

function isToday(date) {
    const today = new Date();
    return date.toDateString() === today.toDateString();
}

function isScheduledDay(habit, date) {
    // null/undefined/empty = every day
    if (!habit.schedule_days || habit.schedule_days.length === 0 || habit.schedule_days.length === 7) {
        return true;
    }
    return habit.schedule_days.includes(date.getDay());
}

function getScheduleLabel(scheduleDays) {
    if (!scheduleDays || scheduleDays.length === 0 || scheduleDays.length === 7) return 'Daily';
    if (scheduleDays.length === 5 && !scheduleDays.includes(0) && !scheduleDays.includes(6)) return 'Weekdays';
    if (scheduleDays.length === 2 && scheduleDays.includes(0) && scheduleDays.includes(6)) return 'Weekends';
    return scheduleDays.map(d => DAY_LABELS[d].slice(0, 2)).join(', ');
}

export default function HabitTracker({ user, onDataChange }) {
    const [habits, setHabits] = useState([]);
    const [logs, setLogs] = useState({});
    const [showAddForm, setShowAddForm] = useState(false);
    const [newHabitName, setNewHabitName] = useState('');
    const [selectedIcon, setSelectedIcon] = useState('📋');
    const [selectedDays, setSelectedDays] = useState([0, 1, 2, 3, 4, 5, 6]); // all days by default
    const [loading, setLoading] = useState(true);

    const weekDates = getWeekDates();

    useEffect(() => {
        fetchHabits();
    }, []);

    const fetchHabits = async () => {
        setLoading(true);
        const { data: habitsData } = await supabase
            .from('habits')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at');

        if (habitsData) {
            setHabits(habitsData);
            await fetchLogs(habitsData);
        }
        setLoading(false);
    };

    const fetchLogs = async (habitsData) => {
        const startDate = formatDateISO(weekDates[0]);
        const endDate = formatDateISO(weekDates[6]);

        const { data: logsData } = await supabase
            .from('habit_logs')
            .select('*')
            .eq('user_id', user.id)
            .gte('date', startDate)
            .lte('date', endDate);

        if (logsData) {
            const logsMap = {};
            logsData.forEach((log) => {
                const key = `${log.habit_id}_${log.date}`;
                logsMap[key] = log;
            });
            setLogs(logsMap);
        }
    };

    const toggleHabit = async (habitId, date) => {
        const dateStr = formatDateISO(date);
        const key = `${habitId}_${dateStr}`;
        const existing = logs[key];

        if (existing) {
            const newCompleted = !existing.completed;
            await supabase
                .from('habit_logs')
                .update({ completed: newCompleted })
                .eq('id', existing.id);

            setLogs((prev) => ({
                ...prev,
                [key]: { ...existing, completed: newCompleted },
            }));
        } else {
            const { data } = await supabase
                .from('habit_logs')
                .insert({
                    habit_id: habitId,
                    user_id: user.id,
                    date: dateStr,
                    completed: true,
                })
                .select()
                .single();

            if (data) {
                setLogs((prev) => ({ ...prev, [key]: data }));
            }
        }
        if (onDataChange) onDataChange();
    };

    const toggleDay = (dayIndex) => {
        setSelectedDays((prev) => {
            if (prev.includes(dayIndex)) {
                // Don't allow deselecting all days
                if (prev.length <= 1) return prev;
                return prev.filter((d) => d !== dayIndex);
            }
            return [...prev, dayIndex].sort();
        });
    };

    const setPreset = (preset) => {
        if (preset === 'daily') setSelectedDays([0, 1, 2, 3, 4, 5, 6]);
        else if (preset === 'weekdays') setSelectedDays([1, 2, 3, 4, 5]);
        else if (preset === 'weekends') setSelectedDays([0, 6]);
    };

    const addHabit = async (e) => {
        e.preventDefault();
        if (!newHabitName.trim()) return;

        const scheduleDays = selectedDays.length === 7 ? null : selectedDays;

        const { data } = await supabase
            .from('habits')
            .insert({
                user_id: user.id,
                name: newHabitName.trim(),
                icon: selectedIcon,
                schedule_days: scheduleDays,
            })
            .select()
            .single();

        if (data) {
            setHabits((prev) => [...prev, data]);
            setNewHabitName('');
            setSelectedIcon('📋');
            setSelectedDays([0, 1, 2, 3, 4, 5, 6]);
            setShowAddForm(false);
        }
    };

    const deleteHabit = async (habitId) => {
        await supabase.from('habits').delete().eq('id', habitId);
        setHabits((prev) => prev.filter((h) => h.id !== habitId));
        if (onDataChange) onDataChange();
    };

    const isChecked = (habitId, date) => {
        const key = `${habitId}_${formatDateISO(date)}`;
        return logs[key]?.completed || false;
    };

    return (
        <div className="card habit-tracker">
            <div className="card-header">
                <div>
                    <h2 className="today-title">Today</h2>
                    <p className="today-date">
                        {new Date().toLocaleDateString('en-US', {
                            weekday: 'long',
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                        }).toUpperCase()}
                    </p>
                </div>
                <button
                    className="btn-primary"
                    onClick={() => setShowAddForm(!showAddForm)}
                >
                    + New Habit
                </button>
            </div>

            {showAddForm && (
                <form className="add-form" onSubmit={addHabit}>
                    <div className="icon-picker">
                        {ICONS.map((icon) => (
                            <button
                                type="button"
                                key={icon}
                                className={`icon-btn ${selectedIcon === icon ? 'selected' : ''}`}
                                onClick={() => setSelectedIcon(icon)}
                            >
                                {icon}
                            </button>
                        ))}
                    </div>

                    {/* Day-of-week selector */}
                    <div className="schedule-selector">
                        <div className="schedule-presets">
                            <button type="button" className={`preset-btn ${selectedDays.length === 7 ? 'active' : ''}`} onClick={() => setPreset('daily')}>Daily</button>
                            <button type="button" className={`preset-btn ${selectedDays.length === 5 && !selectedDays.includes(0) && !selectedDays.includes(6) ? 'active' : ''}`} onClick={() => setPreset('weekdays')}>Weekdays</button>
                            <button type="button" className={`preset-btn ${selectedDays.length === 2 && selectedDays.includes(0) && selectedDays.includes(6) ? 'active' : ''}`} onClick={() => setPreset('weekends')}>Weekends</button>
                        </div>
                        <div className="day-picker">
                            {DAY_LABELS.map((label, i) => (
                                <button
                                    type="button"
                                    key={i}
                                    className={`day-btn ${selectedDays.includes(i) ? 'active' : ''}`}
                                    onClick={() => toggleDay(i)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="form-row">
                        <input
                            type="text"
                            className="input"
                            placeholder="Habit name..."
                            value={newHabitName}
                            onChange={(e) => setNewHabitName(e.target.value)}
                            autoFocus
                        />
                        <button type="submit" className="btn-primary btn-sm">
                            Add
                        </button>
                    </div>
                </form>
            )}

            {loading ? (
                <div className="loading-skeleton">
                    <div className="skeleton-row" />
                    <div className="skeleton-row" />
                    <div className="skeleton-row" />
                </div>
            ) : (
                <div className="habit-table-wrapper">
                    <table className="habit-table">
                        <thead>
                            <tr>
                                <th className="task-col">TASK</th>
                                {weekDates.map((date) => (
                                    <th
                                        key={date.toISOString()}
                                        className={`date-col ${isToday(date) ? 'today' : ''}`}
                                    >
                                        {formatDateShort(date)}
                                    </th>
                                ))}
                                <th className="action-col"></th>
                            </tr>
                        </thead>
                        <tbody>
                            {habits.map((habit) => (
                                <tr key={habit.id} className="habit-row">
                                    <td className="task-cell">
                                        <span className="habit-icon">{habit.icon}</span>
                                        <div className="habit-info">
                                            <span className="habit-name">{habit.name}</span>
                                            {habit.schedule_days && habit.schedule_days.length < 7 && (
                                                <span className="habit-schedule">{getScheduleLabel(habit.schedule_days)}</span>
                                            )}
                                        </div>
                                    </td>
                                    {weekDates.map((date) => {
                                        const scheduled = isScheduledDay(habit, date);
                                        return (
                                            <td
                                                key={date.toISOString()}
                                                className={`check-cell ${isToday(date) ? 'today' : ''} ${!scheduled ? 'off-day' : ''}`}
                                            >
                                                {scheduled ? (
                                                    <label className="checkbox-container">
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked(habit.id, date)}
                                                            onChange={() => toggleHabit(habit.id, date)}
                                                        />
                                                        <span className="checkmark"></span>
                                                    </label>
                                                ) : (
                                                    <span className="off-marker">—</span>
                                                )}
                                            </td>
                                        );
                                    })}
                                    <td className="action-cell">
                                        <button
                                            className="delete-btn"
                                            onClick={() => deleteHabit(habit.id)}
                                            title="Delete habit"
                                        >
                                            ×
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {habits.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="empty-state">
                                        No habits yet. Click "+ New Habit" to get started!
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
