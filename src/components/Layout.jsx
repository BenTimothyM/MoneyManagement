/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wallet, LogOut, Home, CreditCard, PanelLeftClose, PanelLeftOpen } from 'lucide-react';

const STORAGE_KEY = 'sidebar-collapsed';
const NAV = [
  { to: '/', label: 'Dashboard', icon: Home },
  { to: '/paylater', label: 'PayLater', icon: CreditCard },
];

export default function Layout({ user, onLogout, children }) {
  const name = user.user_metadata?.full_name || user.email;
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(STORAGE_KEY) === '1');

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
  }, [collapsed]);

  const isActive = (to) => pathname === to;

  return (
    <div className="min-h-screen flex">
      {/* Desktop glass sidebar */}
      <aside
        className={`hidden md:flex shrink-0 flex-col glass m-4 p-4 sticky top-4 h-[calc(100vh-2rem)] transition-[width] duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className={`flex items-center mb-8 ${collapsed ? 'flex-col gap-4' : 'justify-between gap-3'}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded-xl bg-emerald-400/15 grid place-items-center text-emerald-300">
              <Wallet size={18} />
            </div>
            {!collapsed && <span className="font-semibold tracking-tight truncate">Money Management</span>}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="btn-ghost shrink-0"
            aria-label={collapsed ? 'Perlebar sidebar' : 'Kecilkan sidebar'}
            title={collapsed ? 'Perlebar sidebar' : 'Kecilkan sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className="space-y-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              title={label}
              aria-label={label}
              className={`btn-ghost w-full gap-2 text-sm ${collapsed ? '' : 'justify-start px-3'} ${
                isActive(to) ? 'bg-white/10 text-white' : ''
              }`}
            >
              <Icon size={16} />
              {!collapsed && label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto space-y-3">
          {!collapsed && (
            <>
              <p className="text-xs text-zinc-500">Masuk sebagai</p>
              <p className="text-sm truncate">{name}</p>
            </>
          )}
          <button
            onClick={onLogout}
            title="Keluar"
            aria-label="Keluar"
            className={`btn-ghost w-full gap-2 text-sm ${collapsed ? '' : 'justify-start px-3'}`}
          >
            <LogOut size={16} />
            {!collapsed && 'Keluar'}
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 pb-28 md:pb-0">
        <div className="max-w-5xl mx-auto p-4 md:p-8">
          {children}
          <footer className="mt-12 text-center text-xs text-zinc-500">
            Dibuat oleh <span className="text-zinc-300">Ben Timothy</span> ·{' '}
            <a href="https://github.com/BenTimothyM" target="_blank" rel="noreferrer" className="hover:text-white transition duration-200">GitHub</a>{' '}·{' '}
            <a href="https://nneb.is-a.dev/" target="_blank" rel="noreferrer" className="hover:text-white transition duration-200">Portfolio</a>
          </footer>
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-3 inset-x-3 glass flex justify-around p-2 z-40">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={`btn-ghost w-auto px-4 gap-2 text-sm ${isActive(to) ? 'bg-white/10 text-white' : ''}`}>
            <Icon size={16} /> {label}
          </Link>
        ))}
        <button onClick={onLogout} className="btn-ghost w-auto px-4 gap-2 text-sm">
          <LogOut size={16} /> Keluar
        </button>
      </nav>
    </div>
  );
}
