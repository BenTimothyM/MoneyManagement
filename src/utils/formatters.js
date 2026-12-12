/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
export const formatIDR = (value, { hidden = false } = {}) => {
  if (hidden) return 'Rp ••••••';
  const n = Number(value || 0);
  return 'Rp ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(n);
};

export const formatDate = (d) =>
  new Date(d).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

export const toISODate = (d) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

export const todayISO = () => toISODate(new Date());

export const CATEGORIES = [
  'Makan & Minum',
  'Hiburan',
  'Transportasi',
  'Kebutuhan Kuliah',
  'Belanja Lainnya',
  'Uang Saku/Gaji',
];

export const WALLET_LABEL = { cash: 'Kas', bank: 'Bank', ewallet: 'E-Wallet' };
