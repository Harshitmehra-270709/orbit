import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

export default function UpcomingEvents({ user }) {
    const [events, setEvents] = useState([]);
    const [showForm, setShowForm] = useState(false);
    const [newEvent, setNewEvent] = useState({
        title: '',
        date: '',
        time: '',
        location: '',
    });

    useEffect(() => {
        fetchEvents();
    }, []);

    const fetchEvents = async () => {
        const today = new Date().toISOString().split('T')[0];
        const { data } = await supabase
            .from('upcoming_events')
            .select('*')
            .eq('user_id', user.id)
            .gte('date', today)
            .order('date', { ascending: true })
            .limit(10);

        if (data) setEvents(data);
    };

    const addEvent = async (e) => {
        e.preventDefault();
        if (!newEvent.title.trim() || !newEvent.date) return;

        const { data } = await supabase
            .from('upcoming_events')
            .insert({
                user_id: user.id,
                title: newEvent.title.trim(),
                date: newEvent.date,
                time: newEvent.time || null,
                location: newEvent.location || null,
            })
            .select()
            .single();

        if (data) {
            setEvents((prev) => [...prev, data].sort((a, b) => a.date.localeCompare(b.date)));
            setNewEvent({ title: '', date: '', time: '', location: '' });
            setShowForm(false);
        }
    };

    const deleteEvent = async (id) => {
        await supabase.from('upcoming_events').delete().eq('id', id);
        setEvents((prev) => prev.filter((ev) => ev.id !== id));
    };

    const formatMonth = (dateStr) => {
        const date = new Date(dateStr + 'T00:00:00');
        return date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    };

    const formatDay = (dateStr) => {
        const date = new Date(dateStr + 'T00:00:00');
        return date.getDate();
    };

    return (
        <div className="card upcoming-events">
            <div className="card-header-sm">
                <h3>Upcoming</h3>
                <button className="icon-add-btn" onClick={() => setShowForm(!showForm)}>
                    📅
                </button>
            </div>

            {showForm && (
                <form className="add-form compact" onSubmit={addEvent}>
                    <input
                        type="text"
                        className="input"
                        placeholder="Event title..."
                        value={newEvent.title}
                        onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                        autoFocus
                    />
                    <div className="form-row">
                        <input
                            type="date"
                            className="input"
                            value={newEvent.date}
                            onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                        />
                    </div>
                    <div className="form-row">
                        <input
                            type="time"
                            className="input"
                            value={newEvent.time}
                            onChange={(e) => setNewEvent({ ...newEvent, time: e.target.value })}
                        />
                        <input
                            type="text"
                            className="input"
                            placeholder="Location"
                            value={newEvent.location}
                            onChange={(e) => setNewEvent({ ...newEvent, location: e.target.value })}
                        />
                    </div>
                    <button type="submit" className="btn-primary btn-sm btn-full">
                        Add Event
                    </button>
                </form>
            )}

            <div className="events-list">
                {events.map((event) => (
                    <div key={event.id} className="event-item">
                        <div className="event-date-badge">
                            <span className="event-month">{formatMonth(event.date)}</span>
                            <span className="event-day">{formatDay(event.date)}</span>
                        </div>
                        <div className="event-details">
                            <span className="event-title">{event.title}</span>
                            <span className="event-meta">
                                {event.time && event.time}
                                {event.time && event.location && ' • '}
                                {event.location && event.location}
                            </span>
                        </div>
                        <button className="delete-btn-sm" onClick={() => deleteEvent(event.id)}>×</button>
                    </div>
                ))}
                {events.length === 0 && (
                    <p className="empty-state-sm">No upcoming events. Click 📅 to add one!</p>
                )}
            </div>
        </div>
    );
}
