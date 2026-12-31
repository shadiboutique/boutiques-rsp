import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';

export const SchemeView: React.FC = () => {
  const { bookings, sales, customOrders, settings, updateSettings, formatPKR } = useBoutique();
  const [month, setMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [period, setPeriod] = useState<'day' | 'month' | 'year'>('month');
  const [search, setSearch] = useState('');
  const today = new Date().toLocaleDateString('en-CA');
  const prefix = period === 'day' ? today : period === 'year' ? month.slice(0, 4) : month;
  const paid: Record<string, boolean> = (settings as any).schemePaid || {};

  // Cancelled and refunded orders earn nothing
  const rows = [
    ...bookings.map((b: any) => ({ o: b, type: 'Rent', no: b.bookingNumber, status: b.status })),
    ...sales.map((o: any) => ({ o, type: 'Sale', no: o.invoiceNumber, status: `${o.status || ''} ${o.paymentStatus || ''}` })),
    ...customOrders.map((o: any) => ({ o, type: 'Custom', no: o.orderNumber, status: o.status })),
  ]
    .filter(({ o, status }) => o.scheme && !/cancel|refund|void/i.test(String(status)))
    .flatMap(({ o, type, no }) => {
      const stamp = String(o.createdAt || o.saleDate || o.bookingDate || '');
      const date = stamp.length > 10 ? new Date(stamp).toLocaleDateString('en-CA') : stamp;
      return o.scheme.lines.map((l: any, i: number) => ({ ...l, key: `${o.id}-${i}`, worker: o.scheme.worker, type, no, date }));
    })
    .filter((r) => r.date.startsWith(prefix) && r.worker.toLowerCase().includes(search.trim().toLowerCase()));

  const workers = [...new Set(rows.map((r) => r.worker.toLowerCase()))].map((key) => {
    const mine = rows.filter((r) => r.worker.toLowerCase() === key);
    return { key, name: mine[0].worker, rows: mine, orders: new Set(mine.map((r) => r.no)).size, total: mine.reduce((a, r) => a + r.amount, 0) };
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h2 className="text-2xl font-bold">Labour Scheme</h2>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Salesman ka naam" className="rounded-lg border px-3 py-2 text-sm" />
        {(['day', 'month', 'year'] as const).map((id) => (
          <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)} className="theme-chip">
            {id === 'day' ? 'Aaj' : id === 'month' ? 'Mahina' : 'Saal'}
          </button>
        ))}
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border px-3 py-2 text-sm" />
      </div>
      <p className="theme-box font-bold">{period === 'day' ? 'Aaj' : period === 'year' ? prefix + ' saal' : prefix} ki kul scheme: {formatPKR(workers.reduce((a, w) => a + w.total, 0))}</p>
      {workers.length === 0 && <p className="text-sm opacity-70">Is muddat mein koi scheme wala order nahi.</p>}
      {workers.map((w) => {
        const key = `${w.key}|${prefix}`;
        return (
          <section key={w.key} className="theme-box">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
              <h3 className="font-bold">{w.name} · {w.orders} order · {formatPKR(w.total)}</h3>
              {period === 'month' && <button type="button" className="theme-chip" onClick={() => void updateSettings({ schemePaid: { ...paid, [key]: !paid[key] } } as any)}>
                {paid[key] ? '✓ Ada ho gayi' : 'Ada nahi hui'}
              </button>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead><tr>{['Date', 'Order', 'Qisam', 'Dress', 'Qeemat', '%', 'Scheme'].map((h) => <th key={h} className="p-1">{h}</th>)}</tr></thead>
                <tbody>
                  {w.rows.map((r) => (
                    <tr key={r.key}>
                      {[r.date, r.no, r.type, r.name, formatPKR(r.price), `${r.rate}%`, formatPKR(r.amount)].map((c, i) => <td key={i} className="p-1">{c}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
};
