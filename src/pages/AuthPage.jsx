/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { useState } from 'react';
import { Wallet, Mail, Lock, User } from 'lucide-react';
import { supabase } from '../lib/supabase';

const translate = (msg = '') => {
  if (msg.includes('Invalid login credentials')) return 'Email atau kata sandi salah.';
  if (msg.includes('already registered')) return 'Email sudah terdaftar.';
  if (msg.includes('Email not confirmed')) return 'Email belum dikonfirmasi. Cek kotak masuk Anda.';
  return msg;
};

const Field = ({ icon: Icon, ...props }) => (
  <div className="relative">
    <Icon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" />
    <input className="field field-icon" {...props} />
  </div>
);

export default function AuthPage({ toast }) {
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setNotice('');
    if (mode === 'register') {
      if (!form.fullName.trim()) return toast.error('Nama lengkap wajib diisi.');
      if (form.password.length < 6) return toast.error('Kata sandi minimal 6 karakter.');
      if (form.password !== form.confirm) return toast.error('Konfirmasi kata sandi tidak cocok.');
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
        if (error) throw error;
        toast.success('Selamat datang kembali!');
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: { data: { full_name: form.fullName.trim() } },
        });
        if (error) throw error;
        if (data.session) toast.success('Akun dibuat, selamat datang!');
        else setNotice('Pendaftaran berhasil. Silakan cek email Anda untuk konfirmasi sebelum masuk.');
      }
    } catch (err) {
      toast.error(translate(err.message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-md glass p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-xl bg-emerald-400/15 grid place-items-center text-emerald-300">
            <Wallet size={20} />
          </div>
          <div>
            <h1 className="font-semibold tracking-tight">Money Management</h1>
            <p className="text-xs text-zinc-500">Manajemen keuanganmu dengan mudah</p>
          </div>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-white/[0.04] mb-6">
          {[['login', 'Masuk'], ['register', 'Daftar Akun Baru']].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => { setMode(k); setNotice(''); }}
              className={`py-2 text-sm rounded-lg transition duration-200 ${mode === k ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && (
            <Field icon={User} type="text" placeholder="Nama lengkap" value={form.fullName} onChange={set('fullName')} required />
          )}
          <Field icon={Mail} type="email" placeholder="Email" value={form.email} onChange={set('email')} required />
          <Field icon={Lock} type="password" placeholder="Kata sandi" value={form.password} onChange={set('password')} required />
          {mode === 'register' && (
            <Field icon={Lock} type="password" placeholder="Konfirmasi kata sandi" value={form.confirm} onChange={set('confirm')} required />
          )}
          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Daftar'}
          </button>
        </form>

        {notice && <p className="mt-4 text-sm text-emerald-300">{notice}</p>}
      </div>
    </div>
  );
}
