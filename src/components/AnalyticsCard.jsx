/**
 * Created by Ben Timothy
 * GitHub: https://github.com/BenTimothyM
 * Portfolio: https://nneb.is-a.dev/
 */
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';

const CAT_COLORS = ['#ffffff', '#d4d4d8', '#a1a1aa', '#71717a', '#52525b', '#e4e4e7'];
const RANGES = [['today', 'Hari Ini'], ['week', 'Minggu Ini'], ['month', 'Bulan Ini'], ['all', 'Semua']];
const FLOW_COLORS = { Pemasukan: '#ffffff', Pengeluaran: '#52525b' };
const tooltipStyle = { background: '#111111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12 };

export default function AnalyticsCard({ range, setRange, income, expense, byCategory, fmt }) {
  const net = income - expense;
  const total = income + expense;
  const flow = [
    { name: 'Pemasukan', value: income },
    { name: 'Pengeluaran', value: expense },
  ].filter((d) => d.value > 0);

  return (
    <div className="glass p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Analitik</h2>
        <select className="field w-auto text-sm py-1.5" value={range} onChange={(e) => setRange(e.target.value)}>
          {RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>

      {/* Pemasukan vs pengeluaran */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-3 text-sm min-w-0">
          <div>
            <p className="text-zinc-400 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-white" /> Pemasukan
            </p>
            <p className="mono text-lg">+ {fmt(income)}</p>
          </div>
          <div>
            <p className="text-zinc-400 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-600" /> Pengeluaran
            </p>
            <p className="mono text-lg text-zinc-300">- {fmt(expense)}</p>
          </div>
          <p className="text-xs text-zinc-500">
            Selisih{' '}
            <span className={`mono ${net >= 0 ? 'text-white' : 'text-zinc-300'}`}>
              {net >= 0 ? '+' : '-'} {fmt(Math.abs(net))}
            </span>
          </p>
        </div>

        <div className="h-36 w-36 shrink-0">
          {flow.length === 0 ? (
            <div className="h-full w-full rounded-full border border-white/10 grid place-items-center text-xs text-zinc-500">
              Belum ada data
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={flow} dataKey="value" nameKey="name" innerRadius={40} outerRadius={64} paddingAngle={3} stroke="none">
                  {flow.map((d) => <Cell key={d.name} fill={FLOW_COLORS[d.name]} />)}
                </Pie>
                <Tooltip
                  formatter={(v, n) => [`${fmt(v)} (${((v / total) * 100).toFixed(1)}%)`, n]}
                  contentStyle={tooltipStyle}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Pengeluaran per kategori */}
      <div className="space-y-3">
        <p className="text-sm font-medium">Pengeluaran per kategori</p>
        {byCategory.length === 0 ? (
          <p className="text-sm text-zinc-500">Belum ada pengeluaran pada periode ini.</p>
        ) : (
          byCategory.map((c, i) => {
            const pct = expense > 0 ? (c.value / expense) * 100 : 0;
            return (
              <div key={c.name}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300">{c.name}</span>
                  <span className="mono text-zinc-400">{fmt(c.value)} · {pct.toFixed(0)}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full transition-all duration-200"
                    style={{ width: `${pct}%`, background: CAT_COLORS[i % CAT_COLORS.length] }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}