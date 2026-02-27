import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';

export default function Partners({ user }) {
    const [partners, setPartners] = useState([]);
    const [pendingReceived, setPendingReceived] = useState([]);
    const [inviteEmail, setInviteEmail] = useState('');
    const [showInvite, setShowInvite] = useState(false);
    const [sending, setSending] = useState(false);
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Auto-match pending invites sent to this user's email
        supabase.rpc('match_pending_partnerships', {
            user_email: user.email,
            user_id_input: user.id,
        }).then(() => fetchPartners());
    }, []);

    const fetchPartners = async () => {
        setLoading(true);

        const { data } = await supabase
            .from('partnerships')
            .select('*')
            .or(`requester_id.eq.${user.id},partner_id.eq.${user.id}`);

        if (data) {
            // Accepted partnerships
            const accepted = data.filter(p => p.status === 'accepted');
            // Load partner profiles
            const partnerIds = accepted.map(p =>
                p.requester_id === user.id ? p.partner_id : p.requester_id
            ).filter(Boolean);

            let profiles = {};
            if (partnerIds.length > 0) {
                const { data: profileData } = await supabase
                    .from('profiles')
                    .select('*')
                    .in('id', partnerIds);
                if (profileData) {
                    profileData.forEach(p => { profiles[p.id] = p; });
                }
            }

            // Deduplicate accepted partnerships
            const uniquePartners = [];
            const seenIds = new Set();

            accepted.forEach(p => {
                const partnerId = p.requester_id === user.id ? p.partner_id : p.requester_id;
                if (!seenIds.has(partnerId)) {
                    seenIds.add(partnerId);
                    uniquePartners.push({
                        ...p,
                        partnerId,
                        partnerName: profiles[partnerId]?.display_name || p.partner_email,
                        partnerEmail: profiles[partnerId]?.email || p.partner_email,
                    });
                }
            });

            setPartners(uniquePartners);

            // Pending received (where I'm the partner and haven't accepted yet)
            const pending = data.filter(p => p.status === 'pending' && p.partner_id === user.id);
            // Get requester profiles
            const requesterIds = pending.map(p => p.requester_id);
            if (requesterIds.length > 0) {
                const { data: reqProfiles } = await supabase
                    .from('profiles')
                    .select('*')
                    .in('id', requesterIds);
                if (reqProfiles) {
                    reqProfiles.forEach(p => { profiles[p.id] = p; });
                }
            }

            setPendingReceived(pending.map(p => ({
                ...p,
                requesterName: profiles[p.requester_id]?.display_name || 'Unknown',
            })));
        }

        setLoading(false);
    };

    const sendInvite = async (e) => {
        e.preventDefault();
        if (!inviteEmail.trim()) return;
        if (inviteEmail.trim().toLowerCase() === user.email.toLowerCase()) {
            setMessage("You can't partner with yourself!");
            return;
        }

        setSending(true);
        setMessage('');

        // Look up user by email
        const { data: targetProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('id', (
                await supabase.rpc('get_user_id_by_email', { email_input: inviteEmail.trim().toLowerCase() })
            ).data)
            .single();

        // Simpler approach: just store the email and let them accept when they matchh
        // We need to find the user ID from email - use a custom approach
        // Since we can't directly query auth.users, we'll store the invite with email
        // and match on login

        // Check if partnership already exists
        const { data: existing } = await supabase
            .from('partnerships')
            .select('id')
            .eq('requester_id', user.id)
            .eq('partner_email', inviteEmail.trim().toLowerCase());

        if (existing && existing.length > 0) {
            setMessage('You already sent an invite to this email');
            setSending(false);
            return;
        }

        const { error } = await supabase.from('partnerships').insert({
            requester_id: user.id,
            partner_email: inviteEmail.trim().toLowerCase(),
        });

        if (error) {
            setMessage('Failed to send invite. Try again.');
        } else {
            setMessage('✓ Invite sent! They\'ll see it when they log in.');
            setInviteEmail('');
            setShowInvite(false);
            fetchPartners();
        }
        setSending(false);
    };

    const acceptInvite = async (partnershipId) => {
        await supabase
            .from('partnerships')
            .update({ status: 'accepted', partner_id: user.id })
            .eq('id', partnershipId);
        fetchPartners();
    };

    const rejectInvite = async (partnershipId) => {
        await supabase
            .from('partnerships')
            .update({ status: 'rejected' })
            .eq('id', partnershipId);
        fetchPartners();
    };

    const removePartner = async (partnershipId) => {
        if (!window.confirm('Remove this accountability partner?')) return;
        await supabase.from('partnerships').delete().eq('id', partnershipId);
        fetchPartners();
    };

    return (
        <div className="card partners-card">
            <div className="card-header-sm">
                <h3>🤝 Partners</h3>
                <button className="icon-add-btn" onClick={() => setShowInvite(!showInvite)} title="Invite partner">
                    +
                </button>
            </div>

            {showInvite && (
                <form className="add-form compact" onSubmit={sendInvite}>
                    <div className="form-row">
                        <input
                            type="email"
                            className="input"
                            placeholder="Friend's email..."
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value)}
                            autoFocus
                            required
                        />
                        <button type="submit" className="btn-primary btn-sm" disabled={sending}>
                            {sending ? '...' : 'Invite'}
                        </button>
                    </div>
                </form>
            )}

            {message && (
                <div className={`partner-message ${message.startsWith('✓') ? 'success' : 'error'}`}>
                    {message}
                </div>
            )}

            {/* Pending invites received */}
            {pendingReceived.length > 0 && (
                <div className="partner-pending">
                    <div className="partner-pending-label">Pending Invites</div>
                    {pendingReceived.map((p) => (
                        <div key={p.id} className="partner-invite-item">
                            <div className="partner-invite-info">
                                <span className="partner-invite-name">{p.requesterName}</span>
                                <span className="partner-invite-text">wants to be your partner</span>
                            </div>
                            <div className="partner-invite-actions">
                                <button className="btn-accept" onClick={() => acceptInvite(p.id)}>Accept</button>
                                <button className="btn-reject" onClick={() => rejectInvite(p.id)}>✕</button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {loading ? (
                <div className="loading-skeleton">
                    <div className="skeleton-row" style={{ height: 40 }} />
                </div>
            ) : partners.length === 0 ? (
                <div className="empty-state-sm">
                    No partners yet. Invite a friend to track together!
                </div>
            ) : (
                <div className="partners-list">
                    {partners.map((p) => (
                        <div key={p.id} className="partner-item">
                            <div className="partner-avatar">
                                {p.partnerName[0]?.toUpperCase() || '?'}
                            </div>
                            <div className="partner-info">
                                <span className="partner-name">{p.partnerName}</span>
                                <span className="partner-email-small">{p.partnerEmail}</span>
                            </div>
                            <button className="delete-btn-sm" onClick={() => removePartner(p.id)} title="Remove">×</button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
