import React, { useEffect, useState } from 'react';

type Stat = { label: string; value: number; money?: boolean };

interface Props {
  main: Stat[];
  more: Stat[];
  payments: { date: string; type: string; amount: number }[];
  today: string;
  available: number;
  total: number;
  formatPKR: (n: number) => string;
}

const INCOME = ['advance', 'remaining_rental', 'late_fee', 'damage_deduction', 'custom_advance', 'sale_full', 'sale_partial', 'custom_balance'];

function CountUp({ value, money, formatPKR }: { value: number; money?: boolean; formatPKR: Props['formatPKR'] }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{money ? formatPKR(shown) : shown}</>;
}

export function DashboardInsights({ main, more, payments, today, available, total, formatPKR }: Props) {
  const [y, m] = today.split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 6 + i, 1));
    const key = d.toISOString().slice(0, 7);
    const sum = payments.filter((p) => p.date.startsWith(key) && INCOME.includes(p.type)).reduce((s, p) => s + p.amount, 0);
    return { key, label: d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), sum };
  });
  const max = Math.max(1, ...months.map((x) => x.sum));
  const percent = total ? Math.round((available / total) * 100) : 0;
  const tile = (s: Stat, i: number, big: boolean) => (
    <div key={s.label} className="tile" style={{ animationDelay: `${i * 50}ms` }}>
      <p className="text-xs opacity-70">{s.label}</p>
      <p className={`${big ? 'text-2xl' : 'text-base'} font-bold mt-1`}>
        <CountUp value={s.value} money={s.money} formatPKR={formatPKR} />
      </p>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{main.map((s, i) => tile(s, i, true))}</div>
      <div className="grid lg:grid-cols-3 gap-3">
        <div className="tile lg:col-span-2">
          <p className="font-bold mb-3">Performance</p>
          <div className="flex items-end gap-3 h-44">
            {months.map((x, i) => (
              <div key={x.key} className="flex-1 h-full flex flex-col justify-end items-center gap-1" title={formatPKR(x.sum)}>
                <div className="bar" style={{ height: `${Math.max(3, (x.sum / max) * 85)}%`, animationDelay: `${i * 80}ms` }} />
                <span className="text-[11px] opacity-70">{x.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="tile flex flex-col items-center justify-center gap-3">
          <p className="font-bold">Available</p>
          <div className="gauge" style={{ background: `conic-gradient(var(--accent) ${percent}%, rgba(128,128,128,.18) 0)` }}>
            <span>{percent}%</span>
          </div>
          <p className="text-xs opacity-70">{available} / {total}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">{more.map((s, i) => tile(s, i + 4, false))}</div>
    </div>
  );
}
