/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useEffect, useMemo, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from './lib/supabase';
import Layout from './components/Layout';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import PayLater from './pages/PayLater';

export default function App() {
  const [session, setSession] = useState(undefined);
  const [toasts, setToasts] = useState([]);

  const toast = useMemo(() => {
    const push = (msg, type) => {
      const id = crypto.randomUUID();
      setToasts((t) => [...t, { id, msg, type }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
    };
    return { success: (m) => push(m, 'ok'), error: (m) => push(m, 'err') };
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast.error(error.message);
    else toast.success('Berhasil keluar.');
  };

  if (session === undefined) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="h-10 w-10 rounded-full border-2 border-white/20 border-t-white animate-spin" />
      </div>
    );
  }

  const protectedPage = (page) =>
    session ? (
      <Layout user={session.user} onLogout={logout}>{page}</Layout>
    ) : (
      <Navigate to="/login" replace />
    );

  return (
    <>
      <Routes>
        <Route path="/login" element={session ? <Navigate to="/" replace /> : <AuthPage toast={toast} />} />
        <Route path="/" element={protectedPage(<Dashboard user={session?.user} toast={toast} />)} />
        <Route path="/paylater" element={protectedPage(<PayLater user={session?.user} toast={toast} />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <div className="fixed top-4 right-4 z-50 space-y-2 w-[min(90vw,320px)]">
        {toasts.map((t) => (
          <div key={t.id} className="glass px-4 py-3 flex items-start gap-3 text-sm">
            {t.type === 'ok'
              ? <CheckCircle2 size={18} className="text-emerald-300 shrink-0" />
              : <XCircle size={18} className="text-rose-300 shrink-0" />}
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </>
  );
}
