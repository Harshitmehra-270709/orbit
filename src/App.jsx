import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Analytics from './pages/Analytics';
import Journal from './pages/Journal';
import Comparison from './pages/Comparison';
import Settings from './pages/Settings';

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="app-loading">
        <div className="logo-icon large pulse">O</div>
      </div>
    );
  }

  if (!session) return <Auth />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard user={session.user} />} />
        <Route path="/analytics" element={<Analytics user={session.user} />} />
        <Route path="/journal" element={<Journal user={session.user} />} />
        <Route path="/comparison" element={<Comparison user={session.user} />} />
        <Route path="/settings" element={<Settings user={session.user} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
