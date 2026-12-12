/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Eye, EyeOff, Banknote, Landmark, Smartphone, Wallet, Trash2 } from 'lucide-react';
import DebtsSection from '../components/DebtsSection';
import UpcomingSection from '../components/UpcomingSection';
import SavingsSection from '../components/SavingsSection';
import WalletsSection from '../components/WalletsSection';
import { supabase } from '../lib/supabase';
import { formatIDR, formatDate, toISODate, todayISO, CATEGORIES, WALLET_LABEL } from '../utils/formatters';

const ICONS = { cash: Banknote, bank: Landmark, ewallet: Smartphone };
const COLORS = ['#34d399', '#f59e0b', '#60a5fa', '#f87171', '#a78bfa', '#94a3b8'];
const RANGES = [['today', 'Hari Ini'], ['week', 'Minggu Ini'], ['month', 'Bulan Ini'], ['all', 'Semua']];
const PERIODS = [['daily', 'Harian'], ['weekly', 'Mingguan'], ['monthly', 'Bulanan']];
const PERIOD_RANGE = { daily: 'today', weekly: 'week', monthly: 'month' };
const TX_INIT = { title: '', amount: '', type: 'expense', category: CATEGORIES[0], wallet_id: '', tx_date: todayISO() };
const TF_INIT = { from: '', to: '', amount: '', fee: '' };

const startOf = (range) => {
  const now = new Date();
  if (range === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === 'week') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }
  if (range === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  return new Date(0);
};

const sumAmount = (arr) => arr.reduce((s, x) => s + Number(x.amount), 0);

const Skeleton = ({ className = '' }) => <div className={`rounded-xl bg-white/5 animate-pulse ${className}`} />;

export default function Dashboard({ user, toast }) {
  const [wallets, setWallets] = useState([]);
  const [txs, setTxs] = useState([]);
  const [limits, setLimits] = useState({ daily: 0, weekly: 0, monthly: 0 });
  const [limitDraft, setLimitDraft] = useState({ daily: '', weekly: '', monthly: '' });
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [range, setRange] = useState('month');
  const [tx, setTx] = useState(TX_INIT);
  const [tf, setTf] = useState(TF_INIT);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [w, t, l] = await Promise.all([
      supabase.from('wallets').select('*').order('created_at'),
      supabase.from('transactions').select('*')
        .order('tx_date', { ascending: false }).order('created_at', { ascending: false }).limit(500),
      supabase.from('spending_limits').select('*'),
    ]);
    const err = w.error || t.error || l.error;
    if (err) toast.error(err.message);
    const lim = { daily: 0, weekly: 0, monthly: 0, ...Object.fromEntries((l.data ?? []).map((r) => [r.period, Number(r.amount)])) };
    setWallets(w.data ?? []);
    setTxs(t.data ?? []);
    setLimits(lim);
    setLimitDraft(Object.fromEntries(Object.entries(lim).map(([k, v]) => [k, v || ''])));
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const fmt = (v) => formatIDR(v, { hidden });
  const totalBalance = sumAmount(wallets.map((w) => ({ amount: w.balance })));

  const filtered = useMemo(() => {
    const from = toISODate(startOf(range));
    return txs.filter((t) => t.tx_date >= from);
  }, [txs, range]);

  const income = sumAmount(filtered.filter((t) => t.type === 'income'));
  const expense = sumAmount(filtered.filter((t) => t.type === 'expense'));

  const byCategory = useMemo(() => {
    const m = {};
    filtered.filter((t) => t.type === 'expense').forEach((t) => {
      m[t.category] = (m[t.category] || 0) + Number(t.amount);
    });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered]);

  const spentFor = (period) => {
    const from = toISODate(startOf(PERIOD_RANGE[period]));
    return sumAmount(txs.filter((t) => t.type === 'expense' && t.tx_date >= from));
  };

  const addTx = async (e) => {
    e.preventDefault();
    const amount = Number(tx.amount);
    const walletId = tx.wallet_id || wallets[0]?.id;
    if (!tx.title.trim() || !(amount > 0)) return toast.error('Judul dan nominal harus diisi dengan benar.');
    if (!walletId) return toast.error('Belum ada dompet.');
    setBusy(true);
    const { error } = await supabase.from('transactions').insert({
      user_id: user.id, wallet_id: walletId, title: tx.title.trim(), amount,
      type: tx.type, category: tx.category, tx_date: tx.tx_date,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Transaksi tercatat.');
    setTx({ ...TX_INIT, wallet_id: tx.wallet_id });
    load();
  };

  const deleteTx = async (id) => {
    if (!window.confirm('Hapus transaksi ini? Saldo dompet akan dikembalikan.')) return;
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('Transaksi dihapus.');
    load();
  };

  const transfer = async (e) => {
    e.preventDefault();
    const amount = Number(tf.amount);
    const fee = Number(tf.fee || 0);
    const from = wallets.find((w) => w.id === tf.from);
    const to = wallets.find((w) => w.id === tf.to);
    if (!from || !to || from.id === to.id) return toast.error('Pilih dua dompet yang berbeda.');
    if (!(amount > 0) || fee < 0) return toast.error('Nominal transfer tidak valid.');
    if (Number(from.balance) < amount + fee) return toast.error('Saldo dompet asal tidak mencukupi.');
    setBusy(true);
    const { error } = await supabase.from('transfers').insert({
      user_id: user.id, from_wallet_id: from.id, to_wallet_id: to.id, amount, fee,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Transfer berhasil.');
    setTf(TF_INIT);
    load();
  };

  const saveLimits = async (e) => {
    e.preventDefault();
    const rows = PERIODS.map(([p]) => ({ user_id: user.id, period: p, amount: Number(limitDraft[p]) || 0 }));
    const { error } = await supabase.from('spending_limits').upsert(rows, { onConflict: 'user_id,period' });
    if (error) return toast.error(error.message);
    toast.success('Batas pengeluaran disimpan.');
    load();
  };

  return (
    <div className="space-y-6">
      {/* Total balance */}
      <section className="glass p-6 md:p-8 flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-sm text-zinc-400">Total Saldo Gabungan</p>
          {loading ? (
            <Skeleton className="mt-3 h-11 w-64" />
          ) : (
            <p className="mono text-4xl md:text-5xl font-semibold mt-2 tracking-tight break-all">{fmt(totalBalance)}</p>
          )}
        </div>
        <button onClick={() => setHidden((h) => !h)} className="btn-ghost shrink-0" aria-label={hidden ? 'Tampilkan saldo' : 'Sembunyikan saldo'}>
          {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </section>

      {/* Wallets */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {loading
          ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)
          : wallets.map((w) => {
              const Icon = ICONS[w.type] ?? Wallet;
              return (
                <div key={w.id} className="glass p-5 transition duration-200 hover:bg-white/[0.06]">
                  <div className="flex items-center justify-between text-sm text-zinc-400">
                    <span>{w.name}</span>
                    <Icon size={18} />
                  </div>
                  <p className="mono text-xl mt-4">{fmt(w.balance)}</p>
                  <p className="text-xs text-zinc-500 mt-1">{WALLET_LABEL[w.type]}</p>
                </div>
              );
            })}
      </section>

      {/* Tambah dompet */}
      <WalletsSection user={user} toast={toast} wallets={wallets} onChange={load} />

      {/* Analytics + limits */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="glass p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-semibold">Analitik Pengeluaran</h2>
            <select className="field w-auto text-sm py-1.5" value={range} onChange={(e) => setRange(e.target.value)}>
              {RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm mb-4">
            <div><p className="text-zinc-400">Pemasukan</p><p className="mono text-emerald-300">+ {fmt(income)}</p></div>
            <div><p className="text-zinc-400">Pengeluaran</p><p className="mono text-rose-300">- {fmt(expense)}</p></div>
          </div>
          {byCategory.length === 0 ? (
            <p className="text-sm text-zinc-500 py-10 text-center">Belum ada pengeluaran pada periode ini.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="none">
                    {byCategory.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip
                    formatter={(v, n) => [`${fmt(v)} (${expense ? ((v / expense) * 100).toFixed(1) : 0}%)`, n]}
                    contentStyle={{ background: '#18181b', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <form onSubmit={saveLimits} className="glass p-6 space-y-5">
          <h2 className="font-semibold">Batas Pengeluaran</h2>
          {PERIODS.map(([p, label]) => {
            const limit = limits[p];
            const spent = spentFor(p);
            const pct = limit > 0 ? (spent / limit) * 100 : 0;
            const barColor = pct > 100 ? 'bg-rose-400' : pct > 75 ? 'bg-amber-400' : 'bg-emerald-400';
            return (
              <div key={p}>
                <div className="flex justify-between text-sm mb-1.5">
                  <span>{label}</span>
                  <span className="mono text-zinc-400">{fmt(spent)} / {limit > 0 ? fmt(limit) : 'Belum diatur'}</span>
                </div>
                <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                  <div className={`h-full ${barColor} transition-all duration-200`} style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
                <input
                  className="field mt-2 mono"
                  type="number" min="0"
                  placeholder={`Batas ${label.toLowerCase()} (Rp)`}
                  value={limitDraft[p]}
                  onChange={(e) => setLimitDraft((d) => ({ ...d, [p]: e.target.value }))}
                />
              </div>
            );
          })}
          <button className="btn-primary w-full">Simpan Batas</button>
        </form>
      </section>

      {/* Forms */}
      <section className="grid md:grid-cols-2 gap-4">
        <form onSubmit={addTx} className="glass p-6 space-y-3">
          <h2 className="font-semibold">Catat Transaksi</h2>
          <input className="field" placeholder="Judul (mis. Nasi goreng)" value={tx.title} onChange={(e) => setTx({ ...tx, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input className="field mono" type="number" min="0" placeholder="Nominal (Rp)" value={tx.amount} onChange={(e) => setTx({ ...tx, amount: e.target.value })} />
            <select className="field" value={tx.type} onChange={(e) => setTx({ ...tx, type: e.target.value })}>
              <option value="expense">Pengeluaran</option>
              <option value="income">Pemasukan</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select className="field" value={tx.category} onChange={(e) => setTx({ ...tx, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select className="field" value={tx.wallet_id} onChange={(e) => setTx({ ...tx, wallet_id: e.target.value })}>
              <option value="">{wallets[0]?.name ?? 'Dompet'} (default)</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <input className="field" type="date" value={tx.tx_date} onChange={(e) => setTx({ ...tx, tx_date: e.target.value })} />
          <button disabled={busy} className="btn-primary w-full">Simpan Transaksi</button>
        </form>

        <form onSubmit={transfer} className="glass p-6 space-y-3">
          <h2 className="font-semibold">Transfer Antar Dompet</h2>
          <div className="grid grid-cols-2 gap-3">
            <select className="field" value={tf.from} onChange={(e) => setTf({ ...tf, from: e.target.value })}>
              <option value="">Dari…</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <select className="field" value={tf.to} onChange={(e) => setTf({ ...tf, to: e.target.value })}>
              <option value="">Ke…</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input className="field mono" type="number" min="0" placeholder="Nominal (Rp)" value={tf.amount} onChange={(e) => setTf({ ...tf, amount: e.target.value })} />
            <input className="field mono" type="number" min="0" placeholder="Biaya admin (opsional)" value={tf.fee} onChange={(e) => setTf({ ...tf, fee: e.target.value })} />
          </div>
          <p className="text-xs text-zinc-500">Transfer tidak dihitung sebagai pemasukan atau pengeluaran.</p>
          <button disabled={busy} className="btn-primary w-full">Transfer</button>
        </form>
      </section>

      {/* Utang/piutang, beban mendatang, tabungan */}
      <section className="grid md:grid-cols-2 gap-4 items-start">
        <DebtsSection user={user} toast={toast} wallets={wallets} fmt={fmt} onChange={load} />
        <UpcomingSection user={user} toast={toast} wallets={wallets} fmt={fmt} onChange={load} />
      </section>
      <SavingsSection user={user} toast={toast} wallets={wallets} fmt={fmt} onChange={load} />

      {/* Transactions list */}
      <section className="glass p-6">
        <h2 className="font-semibold mb-4">Riwayat Transaksi</h2>
        {loading ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : txs.length === 0 ? (
          <p className="text-sm text-zinc-500 py-6 text-center">Belum ada transaksi. Mulai catat di atas.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {txs.slice(0, 30).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm">{t.title}</p>
                  <p className="text-xs text-zinc-500">
                    {t.category} · {wallets.find((w) => w.id === t.wallet_id)?.name ?? '—'} · {formatDate(t.tx_date)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`mono text-sm ${t.type === 'income' ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {t.type === 'income' ? '+' : '-'} {fmt(t.amount)}
                  </span>
                  <button onClick={() => deleteTx(t.id)} className="btn-ghost" aria-label="Hapus transaksi">
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
