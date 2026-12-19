/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatIDR, formatDate, todayISO, toISODate, CATEGORIES } from '../utils/formatters';
import { buildInstallments, barColor, usagePct } from '../utils/paylater';

const ACC_INIT = { platform: '', credit_limit: '', due_day: '10' };
const PUR_INIT = { account_id: '', title: '', amount: '', category: CATEGORIES[0], purchase_date: todayISO(), tenor: '2' };

const ProgressBar = ({ pct, plain = false }) => (
  <div className="h-2 rounded-full bg-white/5 overflow-hidden">
    <div
      className={`h-full ${plain ? 'bg-emerald-400' : barColor(pct)} transition-all duration-200`}
      style={{ width: `${Math.min(pct, 100)}%` }}
    />
  </div>
);

export default function PayLater({ user, toast }) {
  const [accounts, setAccounts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [installments, setInstallments] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [accForm, setAccForm] = useState(ACC_INIT);
  const [purForm, setPurForm] = useState(PUR_INIT);
  const [payFrom, setPayFrom] = useState({});

  const load = useCallback(async () => {
    const [a, p, i, w] = await Promise.all([
      supabase.from('paylater_accounts').select('*').order('created_at'),
      supabase.from('paylater_purchases').select('*').order('purchase_date', { ascending: false }),
      supabase.from('paylater_installments').select('*').order('due_date'),
      supabase.from('wallets').select('*').order('created_at'),
    ]);
    const err = a.error || p.error || i.error || w.error;
    if (err) toast.error(err.message);
    setAccounts(a.data ?? []);
    setPurchases(p.data ?? []);
    setInstallments(i.data ?? []);
    setWallets(w.data ?? []);
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const fmt = (v) => formatIDR(v);

  // Derived data
  const accountById = useMemo(() => Object.fromEntries(accounts.map((a) => [a.id, a])), [accounts]);
  const purchaseById = useMemo(() => Object.fromEntries(purchases.map((p) => [p.id, p])), [purchases]);
  const unpaid = useMemo(() => installments.filter((i) => i.status === 'unpaid'), [installments]);

  // Used limit = sum of unpaid installments (the remaining debt on PayLater)
  const usedBy = useMemo(() => {
    const m = {};
    unpaid.forEach((i) => { m[i.account_id] = (m[i.account_id] || 0) + Number(i.amount); });
    return m;
  }, [unpaid]);

  const paidBy = useMemo(() => {
    const m = {};
    installments.filter((i) => i.status === 'paid').forEach((i) => { m[i.purchase_id] = (m[i.purchase_id] || 0) + 1; });
    return m;
  }, [installments]);

  const totalLimit = accounts.reduce((s, a) => s + Number(a.credit_limit), 0);
  const totalUsed = Object.values(usedBy).reduce((s, v) => s + v, 0);
  const remainingLimit = totalLimit - totalUsed;

  const now = new Date();
  const endOfMonth = toISODate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const billThisMonth = unpaid
    .filter((i) => i.due_date <= endOfMonth)
    .reduce((s, i) => s + Number(i.amount), 0);

  // Actions
  const addAccount = async (e) => {
    e.preventDefault();
    const limit = Number(accForm.credit_limit);
    const due = Number(accForm.due_day);
    if (!accForm.platform.trim() || !(limit > 0)) return toast.error('Platform dan limit harus diisi dengan benar.');
    if (!(Number.isInteger(due) && due >= 1 && due <= 28)) return toast.error('Tanggal jatuh tempo harus antara 1 dan 28.');
    setBusy(true);
    const { error } = await supabase.from('paylater_accounts').insert({
      user_id: user.id, platform: accForm.platform.trim(), credit_limit: limit, due_day: due,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Akun PayLater ditambahkan.');
    setAccForm(ACC_INIT);
    load();
  };

  const deleteAccount = async (a) => {
    if ((usedBy[a.id] || 0) > 0) return toast.error('Lunasi tagihan akun ini sebelum menghapusnya.');
    if (!window.confirm(`Hapus akun ${a.platform} beserta riwayatnya?`)) return;
    const { error } = await supabase.from('paylater_accounts').delete().eq('id', a.id);
    if (error) return toast.error(error.message);
    load();
  };

  const addPurchase = async (e) => {
    e.preventDefault();
    const account = accountById[purForm.account_id];
    const amount = Number(purForm.amount);
    const tenor = Number(purForm.tenor);
    if (!account) return toast.error('Pilih akun PayLater.');
    if (!purForm.title.trim() || !(amount > 0)) return toast.error('Judul dan nominal harus diisi dengan benar.');
    if (!(Number.isInteger(tenor) && tenor >= 1 && tenor <= 24)) return toast.error('Tenor harus 1 sampai 24 bulan.');

    const remaining = Number(account.credit_limit) - (usedBy[account.id] || 0);
    if (amount > remaining) return toast.error(`Melebihi sisa limit ${account.platform} (${fmt(remaining)}).`);

    setBusy(true);
    const { data: purchase, error } = await supabase.from('paylater_purchases').insert({
      user_id: user.id, account_id: account.id, title: purForm.title.trim(), amount,
      category: purForm.category, purchase_date: purForm.purchase_date, tenor_months: tenor,
    }).select().single();

    if (error) { setBusy(false); return toast.error(error.message); }

    const rows = buildInstallments({
      amount, tenor, dueDay: account.due_day, purchaseDate: purForm.purchase_date,
    }).map((r) => ({ ...r, user_id: user.id, purchase_id: purchase.id, account_id: account.id }));

    const { error: iErr } = await supabase.from('paylater_installments').insert(rows);
    setBusy(false);

    if (iErr) {
      // Roll back the purchase so it does not exist without its installments
      await supabase.from('paylater_purchases').delete().eq('id', purchase.id);
      return toast.error(iErr.message);
    }

    toast.success(`Transaksi dicicil ${tenor}x di ${account.platform}.`);
    setPurForm(PUR_INIT);
    load();
  };

  const deletePurchase = async (p) => {
    if ((paidBy[p.id] || 0) > 0) return toast.error('Ada cicilan yang sudah dibayar, jadi transaksi tidak bisa dihapus.');
    if (!window.confirm('Hapus transaksi ini beserta cicilannya?')) return;
    const { error } = await supabase.from('paylater_purchases').delete().eq('id', p.id);
    if (error) return toast.error(error.message);
    load();
  };

  // Pay an installment from a wallet. Not recorded as a new expense, since the purchase already was.
  const payInstallment = async (inst) => {
    const wallet = wallets.find((w) => w.id === (payFrom[inst.id] || wallets[0]?.id));
    if (!wallet) return toast.error('Belum ada dompet.');
    const amount = Number(inst.amount);
    if (Number(wallet.balance) < amount) return toast.error(`Saldo ${wallet.name} tidak mencukupi.`);

    const { error: iErr } = await supabase.from('paylater_installments')
      .update({ status: 'paid', paid_at: new Date().toISOString(), wallet_id: wallet.id })
      .eq('id', inst.id);
    if (iErr) return toast.error(iErr.message);

    const { error: wErr } = await supabase.from('wallets')
      .update({ balance: Number(wallet.balance) - amount })
      .eq('id', wallet.id);
    if (wErr) {
      // Undo the status change so the bill stays unpaid
      await supabase.from('paylater_installments').update({ status: 'unpaid', paid_at: null, wallet_id: null }).eq('id', inst.id);
      return toast.error(wErr.message);
    }

    toast.success(`Cicilan dibayar dari ${wallet.name}.`);
    load();
  };

  // Preview for the purchase form
  const previewAmount = Number(purForm.amount);
  const previewTenor = Number(purForm.tenor);
  const perMonth = previewAmount > 0 && previewTenor > 0 ? Math.floor(previewAmount / previewTenor) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">PayLater</h1>
        <p className="text-sm text-zinc-500">Kelola limit, transaksi, dan cicilan dari akun PayLater Anda.</p>
      </div>

      {/* Ringkasan */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass p-5">
          <p className="text-sm text-zinc-400">Total Limit</p>
          <p className="mono text-xl mt-3">{fmt(totalLimit)}</p>
        </div>
        <div className="glass p-5">
          <p className="text-sm text-zinc-400">Sisa Limit</p>
          <p className="mono text-xl mt-3">{fmt(remainingLimit)}</p>
          <p className="mono text-xs text-zinc-500 mt-1">Terpakai {fmt(totalUsed)}</p>
          <div className="mt-3"><ProgressBar pct={usagePct(totalUsed, totalLimit)} /></div>
        </div>
        <div className="glass p-5">
          <p className="text-sm text-zinc-400">Tagihan Bulan Ini</p>
          <p className="mono text-xl mt-3">{fmt(billThisMonth)}</p>
          <p className="text-xs text-zinc-500 mt-1">Termasuk tagihan yang terlambat</p>
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-4 items-start">
        {/* Akun */}
        <div className="glass p-6 space-y-5">
          <h2 className="font-semibold">Akun PayLater</h2>
          <form onSubmit={addAccount} className="grid sm:grid-cols-2 gap-3">
            <input className="field sm:col-span-2" placeholder="Platform (mis. Shopee PayLater)" value={accForm.platform}
              onChange={(e) => setAccForm({ ...accForm, platform: e.target.value })} />
            <input className="field mono" type="number" min="1" placeholder="Limit (Rp)" value={accForm.credit_limit}
              onChange={(e) => setAccForm({ ...accForm, credit_limit: e.target.value })} />
            <input className="field mono" type="number" min="1" max="28" placeholder="Jatuh tempo (tanggal 1-28)" value={accForm.due_day}
              onChange={(e) => setAccForm({ ...accForm, due_day: e.target.value })} />
            <button disabled={busy} className="btn-primary sm:col-span-2">Tambah Akun</button>
          </form>

          {loading ? (
            <div className="h-20 rounded-xl bg-white/5 animate-pulse" />
          ) : accounts.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-4">Belum ada akun PayLater.</p>
          ) : (
            <div className="space-y-3">
              {accounts.map((a) => {
                const used = usedBy[a.id] || 0;
                return (
                  <div key={a.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm truncate">{a.platform}</p>
                        <p className="text-xs text-zinc-500">Jatuh tempo tanggal {a.due_day} setiap bulan</p>
                      </div>
                      <button onClick={() => deleteAccount(a)} className="btn-ghost" aria-label="Hapus akun">
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="flex justify-between text-xs text-zinc-400 mono">
                      <span>{fmt(used)} terpakai</span>
                      <span>limit {fmt(a.credit_limit)}</span>
                    </div>
                    <ProgressBar pct={usagePct(used, a.credit_limit)} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Transaksi baru */}
        <form onSubmit={addPurchase} className="glass p-6 space-y-3">
          <h2 className="font-semibold">Tambah Transaksi PayLater</h2>
          <select className="field" value={purForm.account_id} onChange={(e) => setPurForm({ ...purForm, account_id: e.target.value })}>
            <option value="">Pilih akun…</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.platform} (sisa {fmt(a.credit_limit - (usedBy[a.id] || 0))})
              </option>
            ))}
          </select>
          <input className="field" placeholder="Nama barang / belanja" value={purForm.title}
            onChange={(e) => setPurForm({ ...purForm, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input className="field mono" type="number" min="1" placeholder="Total (Rp)" value={purForm.amount}
              onChange={(e) => setPurForm({ ...purForm, amount: e.target.value })} />
            <input className="field mono" type="number" min="1" max="24" placeholder="Tenor (bulan)" value={purForm.tenor}
              onChange={(e) => setPurForm({ ...purForm, tenor: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select className="field" value={purForm.category} onChange={(e) => setPurForm({ ...purForm, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input className="field" type="date" value={purForm.purchase_date}
              onChange={(e) => setPurForm({ ...purForm, purchase_date: e.target.value })} />
          </div>
          {perMonth > 0 && (
            <p className="text-xs text-zinc-400 rounded-xl bg-white/[0.03] p-3">
              Sekitar <span className="mono text-zinc-200">{fmt(perMonth)}</span> per bulan selama {previewTenor} bulan.
              Cicilan pertama jatuh tempo bulan depan.
            </p>
          )}
          <button disabled={busy} className="btn-primary w-full">Simpan Transaksi</button>
        </form>
      </section>

      {/* Tagihan mendatang */}
      <section className="glass p-6">
        <h2 className="font-semibold mb-1">Tagihan Mendatang</h2>
        <p className="text-xs text-zinc-500 mb-4">Cicilan yang belum dibayar, diurutkan dari jatuh tempo terdekat.</p>
        {loading ? (
          <div className="h-16 rounded-xl bg-white/5 animate-pulse" />
        ) : unpaid.length === 0 ? (
          <p className="text-sm text-zinc-500 py-6 text-center">Tidak ada tagihan. Semua cicilan sudah lunas.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {unpaid.map((i) => {
              const acc = accountById[i.account_id];
              const pur = purchaseById[i.purchase_id];
              const overdue = i.due_date < todayISO();
              return (
                <li key={i.id} className="py-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm truncate">
                      {pur?.title ?? 'Cicilan'} <span className="text-zinc-500">· {i.installment_no}/{pur?.tenor_months}</span>
                    </p>
                    <p className="text-xs text-zinc-500">
                      {acc?.platform} · Jatuh tempo {formatDate(i.due_date)}
                      {overdue && <span className="text-rose-300"> · Terlambat</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="mono text-sm mr-2">{fmt(i.amount)}</span>
                    <select className="field w-auto text-sm py-1.5" value={payFrom[i.id] || ''}
                      onChange={(e) => setPayFrom((p) => ({ ...p, [i.id]: e.target.value }))}>
                      <option value="">{wallets[0]?.name ?? 'Dompet'} (default)</option>
                      {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                    <button onClick={() => payInstallment(i)} className="btn-primary px-3 py-1.5 text-sm flex items-center gap-1.5">
                      <Zap size={14} /> Bayar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Riwayat transaksi PayLater */}
      <section className="glass p-6">
        <h2 className="font-semibold mb-4">Riwayat Transaksi PayLater</h2>
        {loading ? (
          <div className="h-16 rounded-xl bg-white/5 animate-pulse" />
        ) : purchases.length === 0 ? (
          <p className="text-sm text-zinc-500 py-6 text-center">Belum ada transaksi PayLater.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {purchases.map((p) => {
              const acc = accountById[p.account_id];
              const paid = paidBy[p.id] || 0;
              return (
                <li key={p.id} className="py-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm truncate">{p.title}</p>
                      <p className="text-xs text-zinc-500">
                        {acc?.platform} · {p.category} · {formatDate(p.purchase_date)} · {p.tenor_months} bulan
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="mono text-sm">{fmt(p.amount)}</span>
                      <button onClick={() => deletePurchase(p)} className="btn-ghost" aria-label="Hapus transaksi">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1"><ProgressBar pct={usagePct(paid, p.tenor_months)} plain /></div>
                    <span className="text-xs text-zinc-500 mono">{paid}/{p.tenor_months} dibayar</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}