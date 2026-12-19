/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { toISODate } from './formatters';

export const usagePct = (used, limit) =>
  Number(limit) > 0 ? (Number(used) / Number(limit)) * 100 : 0;

export const barColor = (pct) =>
  pct > 100 ? 'bg-rose-400' : pct > 75 ? 'bg-amber-400' : 'bg-emerald-400';

// Splits a purchase into monthly installments. The first installment is due next month.
// The last installment absorbs any rounding remainder so the total always matches.
export const buildInstallments = ({ amount, tenor, dueDay, purchaseDate }) => {
  const [y, m] = purchaseDate.split('-').map(Number);
  const base = Math.floor(amount / tenor);
  let remaining = amount;
  const rows = [];
  for (let i = 1; i <= tenor; i++) {
    const amt = i === tenor ? remaining : base;
    remaining -= amt;
    rows.push({
      installment_no: i,
      amount: amt,
      due_date: toISODate(new Date(y, m - 1 + i, dueDay)),
    });
  }
  return rows;
};