import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import Navbar from '../components/Navbar';

export default function Settings({ user }) {
    const [displayName, setDisplayName] = useState('');
    const [originalName, setOriginalName] = useState('');
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [newPassword, setNewPassword] = useState('');
    const [passwordSaving, setPasswordSaving] = useState(false);
    const [passwordMsg, setPasswordMsg] = useState('');
    const [exporting, setExporting] = useState(false);

    useEffect(() => {
        fetchProfile();
    }, []);

    const fetchProfile = async () => {
        const { data } = await supabase
            .from('profiles')
            .select('display_name')
            .eq('id', user.id)
            .single();
        if (data) {
            setDisplayName(data.display_name || '');
            setOriginalName(data.display_name || '');
        }
    };

    const saveProfile = async () => {
        setSaving(true);
        setSaved(false);
        await supabase
            .from('profiles')
            .upsert({ id: user.id, display_name: displayName, updated_at: new Date().toISOString() });
        setOriginalName(displayName);
        setSaving(false);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
    };

    const changePassword = async () => {
        if (newPassword.length < 6) {
            setPasswordMsg('Password must be at least 6 characters');
            return;
        }
        setPasswordSaving(true);
        setPasswordMsg('');
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) {
            setPasswordMsg(error.message);
        } else {
            setPasswordMsg('Password updated successfully!');
            setNewPassword('');
        }
        setPasswordSaving(false);
    };

    const exportData = async () => {
        setExporting(true);
        const [habits, logs, todos, events] = await Promise.all([
            supabase.from('habits').select('*').eq('user_id', user.id),
            supabase.from('habit_logs').select('*').eq('user_id', user.id),
            supabase.from('todos').select('*').eq('user_id', user.id),
            supabase.from('upcoming_events').select('*').eq('user_id', user.id),
        ]);

        const exportObj = {
            exportedAt: new Date().toISOString(),
            user: { email: user.email },
            habits: habits.data || [],
            habitLogs: logs.data || [],
            todos: todos.data || [],
            upcomingEvents: events.data || [],
        };

        const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `orbit-export-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setExporting(false);
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
    };

    const deleteAccount = async () => {
        if (!window.confirm('Are you sure you want to delete all your data? This cannot be undone.')) return;

        // Delete all user data
        await Promise.all([
            supabase.from('habit_logs').delete().eq('user_id', user.id),
            supabase.from('habits').delete().eq('user_id', user.id),
            supabase.from('todos').delete().eq('user_id', user.id),
            supabase.from('upcoming_events').delete().eq('user_id', user.id),
            supabase.from('profiles').delete().eq('id', user.id),
        ]);

        await supabase.auth.signOut();
    };

    return (
        <div className="dashboard-page">
            <Navbar user={user} />
            <main className="dashboard-main">
                <div className="page-header">
                    <div>
                        <h1 className="page-title">Settings</h1>
                        <p className="page-subtitle">Manage your account and preferences</p>
                    </div>
                </div>

                <div className="settings-layout">
                    {/* Profile Section */}
                    <div className="card settings-card">
                        <div className="settings-section-header">
                            <div className="settings-icon-wrap blue">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                            </div>
                            <div>
                                <h3>Profile</h3>
                                <p className="settings-desc">Your personal information</p>
                            </div>
                        </div>

                        <div className="settings-form">
                            <div className="settings-field">
                                <label className="settings-label">Display Name</label>
                                <input
                                    type="text"
                                    className="input"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    placeholder="Your name"
                                />
                            </div>
                            <div className="settings-field">
                                <label className="settings-label">Email</label>
                                <input type="email" className="input" value={user.email} disabled />
                            </div>
                            <div className="settings-actions">
                                <button
                                    className="btn-primary"
                                    onClick={saveProfile}
                                    disabled={saving || displayName === originalName}
                                >
                                    {saving ? 'Saving...' : saved ? '✓ Saved' : 'Save Changes'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Security Section */}
                    <div className="card settings-card">
                        <div className="settings-section-header">
                            <div className="settings-icon-wrap purple">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                            </div>
                            <div>
                                <h3>Security</h3>
                                <p className="settings-desc">Password and authentication</p>
                            </div>
                        </div>

                        <div className="settings-form">
                            <div className="settings-field">
                                <label className="settings-label">New Password</label>
                                <input
                                    type="password"
                                    className="input"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="••••••••"
                                    minLength={6}
                                />
                            </div>
                            {passwordMsg && (
                                <div className={`settings-message ${passwordMsg.includes('success') ? 'success' : 'error'}`}>
                                    {passwordMsg}
                                </div>
                            )}
                            <div className="settings-actions">
                                <button
                                    className="btn-primary"
                                    onClick={changePassword}
                                    disabled={passwordSaving || !newPassword}
                                >
                                    {passwordSaving ? 'Updating...' : 'Update Password'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Data Section */}
                    <div className="card settings-card">
                        <div className="settings-section-header">
                            <div className="settings-icon-wrap green">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                            </div>
                            <div>
                                <h3>Data</h3>
                                <p className="settings-desc">Export and manage your data</p>
                            </div>
                        </div>

                        <div className="settings-form">
                            <p className="settings-info">
                                Download all your habits, to-dos, events, and logs as a JSON file.
                            </p>
                            <div className="settings-actions">
                                <button className="btn-secondary" onClick={exportData} disabled={exporting}>
                                    {exporting ? 'Exporting...' : '📦 Export All Data'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Danger Zone */}
                    <div className="card settings-card danger-zone">
                        <div className="settings-section-header">
                            <div className="settings-icon-wrap red">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86l-8.6 14.86A2 2 0 0 0 3.42 22h17.16a2 2 0 0 0 1.73-3l-8.58-14.86a2 2 0 0 0-3.46 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
                            </div>
                            <div>
                                <h3>Danger Zone</h3>
                                <p className="settings-desc">Irreversible actions</p>
                            </div>
                        </div>

                        <div className="settings-form">
                            <div className="settings-actions-row">
                                <button className="btn-secondary" onClick={handleLogout}>
                                    Log Out
                                </button>
                                <button className="btn-danger" onClick={deleteAccount}>
                                    Delete All Data
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
