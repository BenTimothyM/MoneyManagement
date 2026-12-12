/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useCallback, useEffect, useState } from 'react';
import { Trash2, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDate, todayISO, CATEGORIES } from '../utils/formatters';

const INIT = { title: '', amount: '', category: CATEGORIES[0], due_date: todayISO() };

export default function UpcomingSection({ user, toast, wallets, fmt, onChange }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(INIT);
  const [payFrom, setPayFrom] = useState({});

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('upcoming_expenses').select('*').order('due_date', { ascending: true });
    if (error) toast.error(error.message);
    setItems(data ?? []);
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.title.trim() || !(amount > 0) || !form.due_date) {
      return toast.error('Judul, nominal, dan tanggal jatuh tempo wajib diisi.');
    }
    const { error } = await supabase.from('upcoming_expenses').insert({
      user_id: user.id, title: form.title.trim(), amount, category: form.category, due_date: form.due_date,
    });
    if (error) return toast.error(error.message);
    toast.success('Beban mendatang ditambahkan.');
    setForm(INIT);
    load();
  };

  const remove = async (id) => {
    if (!window.confirm('Hapus beban ini?')) return;
    const { error } = await supabase.from('upcoming_expenses').delete().eq('id', id);
    if (error) return toast.error(error.message);
    load();
  };

  // Converts the bill into a real expense transaction, then removes it from upcoming.
  const bayar = async (item) => {
    const wallet = wallets.find((w) => w.id === (payFrom[item.id] || wallets[0]?.id));
    if (!wallet) return toast.error('Belum ada dompet.');
    if (Number(wallet.balance) < Number(item.amount)) return toast.error(`Saldo ${wallet.name} tidak mencukupi.`);

    const { error: txErr } = await supabase.from('transactions').insert({
      user_id: user.id, wallet_id: wallet.id, title: item.title, amount: item.amount,
      type: 'expense', category: item.category, tx_date: todayISO(),
    });
    if (txErr) return toast.error(txErr.message);

    const { error } = await supabase.from('upcoming_expenses').delete().eq('id', item.id);
    if (error) return toast.error(error.message);

    toast.success(`${item.title} dibayar dari ${wallet.name}.`);
    onChange();
    load();
  };

  return (
    <section className="glass p-6">
      <h2 className="font-semibold mb-1">Beban Mendatang</h2>
      <p className="text-xs text-zinc-500 mb-4">Tagihan rutin seperti kos, Wi-Fi, atau langganan.</p>

      <form onSubmit={add} className="grid sm:grid-cols-2 gap-3 mb-6">
        <input className="field" placeholder="Nama tagihan (mis. Kos)" value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input className="field mono" type="number" min="0" placeholder="Nominal (Rp)" value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <select className="field" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input className="field" type="date" aria-label="Jatuh tempo" value={form.due_date}
          onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        <button className="btn-primary sm:col-span-2">Tambah Beban</button>
      </form>

      {loading ? (
        <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <p className="text-sm text-zinc-500 py-6 text-center">Belum ada beban mendatang.</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {items.map((item) => {
            const overdue = item.due_date < todayISO();
            return (
              <li key={item.id} className="py-3 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm truncate">{item.title}</p>
                    <p className="text-xs text-zinc-500">
                      {item.category} · Jatuh tempo {formatDate(item.due_date)}
                      {overdue && <span className="text-rose-300"> · Terlambat</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="mono text-sm">{fmt(item.amount)}</span>
                    <button onClick={() => remove(item.id)} className="btn-ghost" aria-label="Hapus beban">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select className="field w-auto text-sm py-1.5" value={payFrom[item.id] || ''}
                    onChange={(e) => setPayFrom((p) => ({ ...p, [item.id]: e.target.value }))}>
                    <option value="">{wallets[0]?.name ?? 'Dompet'} (default)</option>
                    {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <button onClick={() => bayar(item)} className="btn-primary px-3 py-1.5 text-sm flex items-center gap-1.5">
                    <Zap size={14} /> Bayar Sekarang
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
