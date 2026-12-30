import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';

const card = 'theme-box';
const input = 'rounded-lg border px-3 py-2 text-sm w-full';

export const SchemeWorkerField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const { settings } = useBoutique();
  return (
    <label className={`${card} block`}>
      <span className="block text-sm font-bold mb-1">Order laane wale ka naam (Scheme)</span>
      <input className={input} list="scheme-workers" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Khali chhorein agar koi nahi" />
      <datalist id="scheme-workers">
        {((settings as any).schemeWorkers || []).map((w: string) => <option key={w} value={w} />)}
      </datalist>
    </label>
  );
};

export const SchemeSettings: React.FC = () => {
  const { settings, updateSettings, products } = useBoutique();
  const s = settings as any;
  const [rate, setRate] = useState(String(s.schemeRate ?? 1));
  const [workers, setWorkers] = useState((s.schemeWorkers || []).join(', '));
  const [dress, setDress] = useState('');
  const [extra, setExtra] = useState('');
  const rates: Record<string, number> = s.schemeRates || {};
  const save = (patch: object) => void updateSettings(patch as any);
  const valid = (v: string) => v !== '' && Number(v) >= 0 && Number(v) <= 100;

  return (
    <section className={`${card} mb-5 space-y-2`}>
      <h3 className="text-lg font-bold">Labour Scheme</h3>
      <label className="block text-xs">Aam scheme (%)
        <input className={input} type="number" min="0" max="100" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} />
      </label>
      <label className="block text-xs">Workers ke naam (comma se alag karein)
        <input className={input} value={workers} onChange={(e) => setWorkers(e.target.value)} />
      </label>
      <button type="button" className="theme-apply" onClick={() => valid(rate) && save({ schemeRate: Number(rate), schemeWorkers: workers.split(',').map((w: string) => w.trim()).filter(Boolean) })}>Save</button>
      <p className="text-xs font-bold pt-2">Kisi khaas dress par alag scheme</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <select className={input} value={dress} onChange={(e) => setDress(e.target.value)}>
          <option value="">Dress chunein</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input className={input} type="number" min="0" max="100" step="0.1" placeholder="%" value={extra} onChange={(e) => setExtra(e.target.value)} />
        <button type="button" className="theme-chip justify-center" onClick={() => dress && valid(extra) && save({ schemeRates: { ...rates, [dress]: Number(extra) } })}>Lagayein</button>
      </div>
      {Object.entries(rates).map(([id, r]) => (
        <div key={id} className="flex justify-between items-center gap-2 text-xs">
          <span>{products.find((p) => p.id === id)?.name || id}: {r}%</span>
          <button type="button" className="theme-chip" onClick={() => { const next = { ...rates }; delete next[id]; save({ schemeRates: next }); }}>Hatayein</button>
        </div>
      ))}
    </section>
  );
};
