import { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import { supabase } from '../lib/supabase';

export default function Journal({ user }) {
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentDate, setCurrentDate] = useState(new Date().toISOString().split('T')[0]);
    const [currentEntry, setCurrentEntry] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editorText, setEditorText] = useState("");
    const [saving, setSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState("");
    const [isAnimating, setIsAnimating] = useState(false);
    const [animationDirection, setAnimationDirection] = useState('next'); // 'next' | 'prev'
    const [flipPageContent, setFlipPageContent] = useState({ date: null, content: "" });

    useEffect(() => {
        fetchEntries();
    }, [user.id]);

    useEffect(() => {
        // When entries or currentDate changes, find the entry for this date
        const entry = entries.find(e => e.date === currentDate);
        setCurrentEntry(entry || null);
        setEditorText(entry ? entry.content : "");

        // Auto-open editor if today has no entry
        if (currentDate === new Date().toISOString().split('T')[0] && !entry && !loading) {
            setIsEditing(true);
        } else {
            setIsEditing(false);
        }
    }, [entries, currentDate, loading]);

    const fetchEntries = async () => {
        setLoading(true);
        const { data } = await supabase
            .from('journal_entries')
            .select('*')
            .eq('user_id', user.id)
            .order('date', { ascending: false });

        if (data) setEntries(data);
        setLoading(false);
    };

    const handleSave = async () => {
        if (!editorText.trim()) return;
        setSaving(true);
        setSaveMessage("");

        const { error } = await supabase
            .from('journal_entries')
            .upsert({
                user_id: user.id,
                date: currentDate,
                content: editorText.trim(),
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id,date' });

        if (error) {
            setSaveMessage("Failed to save entry.");
        } else {
            setSaveMessage("✓ Saved");
            await fetchEntries(); // Refresh list
            setIsEditing(false);
            setTimeout(() => setSaveMessage(""), 3000);
        }
        setSaving(false);
    };

    const changeDate = (days) => {
        if (isAnimating) return; // Prevent spam clicking

        setFlipPageContent({
            date: currentDate,
            content: currentEntry ? currentEntry.content : ""
        });

        setIsAnimating(true);
        setAnimationDirection(days > 0 ? 'next' : 'prev');

        // Wait for half the animation to swap the underlying text
        setTimeout(() => {
            const d = new Date(currentDate);
            d.setDate(d.getDate() + days);
            setCurrentDate(d.toISOString().split('T')[0]);
        }, 400);

        // End animation
        setTimeout(() => {
            setIsAnimating(false);
            setFlipPageContent({ date: null, content: "" });
        }, 800);
    };

    const formatDateDisplay = (dateStr) => {
        const d = new Date(dateStr + 'T12:00:00'); // Prevent timezone shift
        return d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    };

    const isFutureDate = (days) => {
        const d = new Date(currentDate + 'T12:00:00'); // Prevent timezone shift
        d.setDate(d.getDate() + days);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        d.setHours(0, 0, 0, 0); // Nullify time on target date as well for fair comparison
        return d > today;
    };

    const wordCount = editorText.trim().split(/\s+/).filter(w => w.length > 0).length;

    return (
        <div className="dashboard-page journal-page-wrapper">
            <Navbar user={user} />
            <main className="dashboard-main journal-main">
                <div className="page-header" style={{ marginBottom: '16px' }}>
                    <div>
                        <h1 className="page-title">Daily Journal</h1>
                        <p className="page-subtitle">Your private aesthetic reflections</p>
                    </div>
                </div>

                <div className="journal-controls">
                    <button className="journal-nav-btn" onClick={() => changeDate(-1)}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6" /></svg>
                        Previous Day
                    </button>

                    <div className="journal-date-display">
                        <input
                            type="date"
                            className="journal-date-picker"
                            value={currentDate}
                            max={new Date().toISOString().split('T')[0]}
                            onChange={(e) => setCurrentDate(e.target.value)}
                        />
                        <div className="journal-date-text">{formatDateDisplay(currentDate)}</div>
                    </div>

                    <button
                        className="journal-nav-btn"
                        onClick={() => changeDate(1)}
                        disabled={isFutureDate(1)}
                    >
                        Next Day
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 18 6-6-6-6" /></svg>
                    </button>
                </div>

                {loading ? (
                    <div className="loading-skeleton" style={{ height: '500px', borderRadius: '12px', marginTop: '24px' }}></div>
                ) : (
                    <div className="journal-workspace">
                        <div className="journal-actions-bar">
                            {!isEditing && currentEntry && (
                                <button className="btn-secondary btn-sm" onClick={() => setIsEditing(true)}>
                                    Edit Entry
                                </button>
                            )}
                            {(isEditing || !currentEntry) && (
                                <button className="btn-primary btn-sm" onClick={handleSave} disabled={saving || !editorText.trim()}>
                                    {saving ? 'Saving...' : 'Save Entry'}
                                </button>
                            )}
                            {saveMessage && <span className={`save-message ${saveMessage.includes('Failed') ? 'error' : 'success'}`}>{saveMessage}</span>}
                        </div>

                        {isEditing || !currentEntry ? (
                            <div className="journal-editor-container">
                                <textarea
                                    className="journal-textarea"
                                    placeholder="Write your thoughts for the day... (200-300 words recommended)"
                                    value={editorText}
                                    onChange={(e) => setEditorText(e.target.value)}
                                    autoFocus
                                />
                                <div className="word-count">
                                    {wordCount} words
                                </div>
                            </div>
                        ) : (
                            <div className="journal-book-view">
                                <div className="book-binding"></div>
                                <div className="book-page-container">
                                    {/* Static Background Page */}
                                    <div className="book-page">
                                        <div className="page-date-header">{formatDateDisplay(currentDate)}</div>
                                        <div className="ruled-lines-container">
                                            <div className="ruled-content">
                                                {currentEntry ? currentEntry.content : ""}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Animated Flipping Page Overlay */}
                                    {isAnimating && (
                                        <div className={`flip-page ${animationDirection}`}>
                                            <div className="flip-page-front">
                                                <div className="page-date-header">{formatDateDisplay(flipPageContent.date)}</div>
                                                <div className="ruled-lines-container">
                                                    <div className="ruled-content">
                                                        {flipPageContent.content}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flip-page-back"></div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}
