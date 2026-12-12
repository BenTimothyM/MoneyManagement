/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useCallback, useEffect, useState } from 'react';
import { Trash2, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDate, todayISO } from '../utils/formatters';

const INIT = { person_name: '', amount: '', description: '', due_date: '' };

export default function DebtsSection({ user, toast, wallets, fmt, onChange }) {
  const [tab, setTab] = useState('utang');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(INIT);
  const [payFrom, setPayFrom] = useState({});

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('debts').select('*').order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setItems(data ?? []);
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const shown = items.filter((d) => d.kind === tab);

  const add = async (e) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.person_name.trim() || !(amount > 0)) return toast.error('Nama dan nominal harus diisi dengan benar.');
    const { error } = await supabase.from('debts').insert({
      user_id: user.id, kind: tab, person_name: form.person_name.trim(), amount,
      description: form.description.trim() || null, due_date: form.due_date || null,
    });
    if (error) return toast.error(error.message);
    toast.success(tab === 'utang' ? 'Utang dicatat.' : 'Piutang dicatat.');
    setForm(INIT);
    load();
  };

  const remove = async (id) => {
    if (!window.confirm('Hapus catatan ini?')) return;
    const { error } = await supabase.from('debts').delete().eq('id', id);
    if (error) return toast.error(error.message);
    load();
  };

  // Optional wallet: if chosen, a real transaction is recorded so the balance updates via trigger.
  const markPaid = async (d) => {
    const wallet = wallets.find((w) => w.id === (payFrom[d.id] || ''));
    if (wallet) {
      if (d.kind === 'utang' && Number(wallet.balance) < Number(d.amount)) {
        return toast.error(`Saldo ${wallet.name} tidak mencukupi.`);
      }
      const isUtang = d.kind === 'utang';
      const { error: txErr } = await supabase.from('transactions').insert({
        user_id: user.id, wallet_id: wallet.id,
        title: `${isUtang ? 'Bayar utang' : 'Terima piutang'}: ${d.person_name}`,
        amount: d.amount,
        type: isUtang ? 'expense' : 'income',
        category: isUtang ? 'Belanja Lainnya' : 'Uang Saku/Gaji',
        tx_date: todayISO(),
      });
      if (txErr) return toast.error(txErr.message);
    }
    const { error } = await supabase.from('debts')
      .update({ status: 'lunas', wallet_id: wallet?.id ?? null })
      .eq('id', d.id);
    if (error) return toast.error(error.message);
    toast.success('Ditandai lunas.');
    onChange();
    load();
  };

  const isUtangTab = tab === 'utang';

  return (
    <section className="glass p-6">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
        <h2 className="font-semibold">Utang & Piutang</h2>
        <div className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.04] text-sm">
          {[['utang', 'Utang'], ['piutang', 'Piutang']].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-4 py-1.5 rounded-lg transition duration-200 ${tab === k ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-zinc-500 mb-4">
        {isUtangTab ? 'Uang yang harus Anda kembalikan.' : 'Uang yang akan dikembalikan kepada Anda.'}
      </p>

      <form onSubmit={add} className="grid sm:grid-cols-2 gap-3 mb-6">
        <input className="field" placeholder="Nama orang" value={form.person_name}
          onChange={(e) => setForm({ ...form, person_name: e.target.value })} />
        <input className="field mono" type="number" min="0" placeholder="Nominal (Rp)" value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        <input className="field" placeholder="Keterangan (opsional)" value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <input className="field" type="date" aria-label="Jatuh tempo" value={form.due_date}
          onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        <button className="btn-primary sm:col-span-2">
          Tambah {isUtangTab ? 'Utang' : 'Piutang'}
        </button>
      </form>

      {loading ? (
        <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />)}</div>
      ) : shown.length === 0 ? (
        <p className="text-sm text-zinc-500 py-6 text-center">Belum ada catatan.</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {shown.map((d) => {
            const lunas = d.status === 'lunas';
            const overdue = !lunas && d.due_date && d.due_date < todayISO();
            return (
              <li key={d.id} className="py-3 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm truncate">
                      {d.person_name}
                      {lunas && <span className="ml-2 text-xs text-emerald-300">Lunas</span>}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {d.description || '—'}
                      {d.due_date && ` · Jatuh tempo ${formatDate(d.due_date)}`}
                      {overdue && <span className="text-rose-300"> · Terlambat</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="mono text-sm">{fmt(d.amount)}</span>
                    <button onClick={() => remove(d.id)} className="btn-ghost" aria-label="Hapus catatan">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                {!lunas && (
                  <div className="flex flex-wrap gap-2">
                    <select className="field w-auto text-sm py-1.5" value={payFrom[d.id] || ''}
                      onChange={(e) => setPayFrom((p) => ({ ...p, [d.id]: e.target.value }))}>
                      <option value="">Tanpa ubah dompet</option>
                      {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                    <button onClick={() => markPaid(d)} className="btn-ghost px-3 gap-1.5 text-sm">
                      <Check size={14} /> Tandai Lunas
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
