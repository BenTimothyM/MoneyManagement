/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useCallback, useEffect, useState } from 'react';
import { Trash2, PiggyBank } from 'lucide-react';
import { supabase } from '../lib/supabase';

const INIT = { name: '', target_amount: '' };
const DRAFT_INIT = { amount: '', walletId: '' };

export default function SavingsSection({ user, toast, wallets, fmt, onChange }) {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(INIT);
  const [drafts, setDrafts] = useState({});

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('savings_goals').select('*').order('created_at', { ascending: true });
    if (error) toast.error(error.message);
    setGoals(data ?? []);
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    const target = Number(form.target_amount);
    if (!form.name.trim() || !(target > 0)) return toast.error('Nama dan target harus diisi dengan benar.');
    const { error } = await supabase.from('savings_goals').insert({ user_id: user.id, name: form.name.trim(), target_amount: target });
    if (error) return toast.error(error.message);
    toast.success('Target tabungan dibuat.');
    setForm(INIT);
    load();
  };

  const remove = async (g) => {
    if (Number(g.saved_amount) > 0) {
      return toast.error('Tarik dana tersimpan terlebih dahulu sebelum menghapus target ini.');
    }
    if (!window.confirm('Hapus target tabungan ini?')) return;
    const { error } = await supabase.from('savings_goals').delete().eq('id', g.id);
    if (error) return toast.error(error.message);
    load();
  };

  // Deposit moves money from a wallet into the goal; withdraw moves it back.
  // Savings moves are not recorded as income/expense, so analytics stay accurate.
  const move = async (g, dir) => {
    const d = drafts[g.id] || DRAFT_INIT;
    const amount = Number(d.amount);
    const wallet = wallets.find((w) => w.id === (d.walletId || wallets[0]?.id));
    const saved = Number(g.saved_amount);
    if (!wallet || !(amount > 0)) return toast.error('Pilih dompet dan isi nominal yang valid.');
    if (dir === 'deposit' && Number(wallet.balance) < amount) return toast.error(`Saldo ${wallet.name} tidak mencukupi.`);
    if (dir === 'withdraw' && amount > saved) return toast.error('Melebihi dana yang tersimpan di target ini.');

    const delta = dir === 'deposit' ? amount : -amount;
    const { error: wErr } = await supabase.from('wallets')
      .update({ balance: Number(wallet.balance) - delta }).eq('id', wallet.id);
    if (wErr) return toast.error(wErr.message);

    const { error } = await supabase.from('savings_goals')
      .update({ saved_amount: saved + delta }).eq('id', g.id);
    if (error) return toast.error(error.message);

    toast.success(dir === 'deposit' ? 'Dana ditabung.' : `Dana ditarik ke ${wallet.name}.`);
    setDrafts((p) => ({ ...p, [g.id]: DRAFT_INIT }));
    onChange();
    load();
  };

  const setDraft = (id, patch) => setDrafts((p) => ({ ...p, [id]: { ...(p[id] || DRAFT_INIT), ...patch } }));

  return (
    <section className="glass p-6">
      <h2 className="font-semibold mb-1">Catat Tabungan</h2>
      <p className="text-xs text-zinc-500 mb-4">Target seperti Dana Darurat atau Upgrade Laptop.</p>

      <form onSubmit={add} className="grid sm:grid-cols-3 gap-3 mb-6">
        <input className="field" placeholder="Nama target" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="field mono" type="number" min="0" placeholder="Target (Rp)" value={form.target_amount}
          onChange={(e) => setForm({ ...form, target_amount: e.target.value })} />
        <button className="btn-primary">Buat Target</button>
      </form>

      {loading ? (
        <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 rounded-xl bg-white/5 animate-pulse" />)}</div>
      ) : goals.length === 0 ? (
        <p className="text-sm text-zinc-500 py-6 text-center">Belum ada target tabungan.</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {goals.map((g) => {
            const target = Number(g.target_amount);
            const saved = Number(g.saved_amount);
            const pct = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
            const done = saved >= target;
            const d = drafts[g.id] || DRAFT_INIT;
            return (
              <div key={g.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <PiggyBank size={16} className="text-emerald-300 shrink-0" />
                    <p className="text-sm truncate">{g.name}</p>
                    {done && <span className="text-xs text-emerald-300">Tercapai</span>}
                  </div>
                  <button onClick={() => remove(g)} className="btn-ghost" aria-label="Hapus target">
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="flex justify-between text-xs text-zinc-400">
                  <span className="mono">{fmt(saved)} / {fmt(target)}</span>
                  <span className="mono">{pct.toFixed(0)}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                  <div className="h-full bg-emerald-400 transition-all duration-200" style={{ width: `${pct}%` }} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <input className="field w-28 mono text-sm py-1.5" type="number" min="0" placeholder="Nominal"
                    value={d.amount} onChange={(e) => setDraft(g.id, { amount: e.target.value })} />
                  <select className="field w-auto text-sm py-1.5" value={d.walletId}
                    onChange={(e) => setDraft(g.id, { walletId: e.target.value })}>
                    <option value="">{wallets[0]?.name ?? 'Dompet'} (default)</option>
                    {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <button onClick={() => move(g, 'deposit')} className="btn-primary px-3 py-1.5 text-sm">Tabung</button>
                  <button onClick={() => move(g, 'withdraw')} className="btn-ghost px-3 text-sm">Tarik</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
