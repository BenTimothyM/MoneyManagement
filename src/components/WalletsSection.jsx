/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { WALLET_LABEL } from '../utils/formatters';

const INIT = { name: '', type: 'bank', balance: '' };
const MAX_NAME = 30;

export default function WalletsSection({ user, toast, wallets, onChange }) {
  const [form, setForm] = useState(INIT);
  const [busy, setBusy] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    const name = form.name.trim();
    const balance = Number(form.balance || 0);

    if (!name) return toast.error('Nama dompet wajib diisi.');
    if (name.length > MAX_NAME) return toast.error(`Nama dompet maksimal ${MAX_NAME} karakter.`);
    if (!(balance >= 0)) return toast.error('Saldo awal tidak boleh negatif.');
    if (wallets.some((w) => w.name.toLowerCase() === name.toLowerCase())) {
      return toast.error('Sudah ada dompet dengan nama itu.');
    }

    setBusy(true);
    const { error } = await supabase.from('wallets').insert({
      user_id: user.id, name, type: form.type, balance,
    });
    setBusy(false);

    if (error) return toast.error(error.message);
    toast.success(`Dompet "${name}" ditambahkan.`);
    setForm(INIT);
    onChange();
  };

  return (
    <section className="glass p-6">
      <h2 className="font-semibold mb-1">Tambah Dompet</h2>
      <p className="text-xs text-zinc-500 mb-4">
        {wallets.length === 0
          ? 'Anda belum punya dompet. Buat dompet pertama Anda di sini.'
          : 'Buat dompet sesuai kebutuhan, misalnya Dompet Jajan, GoPay, atau BCA.'}
      </p>

      <form onSubmit={add} className="grid sm:grid-cols-2 gap-3">
        <input
          className="field"
          placeholder="Nama dompet (mis. GoPay)"
          maxLength={MAX_NAME}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <select className="field" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {Object.entries(WALLET_LABEL).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <input
          className="field mono"
          type="number"
          min="0"
          placeholder="Saldo awal (Rp)"
          value={form.balance}
          onChange={(e) => setForm({ ...form, balance: e.target.value })}
        />
        <button disabled={busy} className="btn-primary flex items-center justify-center gap-2">
          <Plus size={16} /> Tambah Dompet
        </button>
      </form>
    </section>
  );
}