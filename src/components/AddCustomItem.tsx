import React, { useState } from 'react';
import { Plus } from 'lucide-react';

interface Props {
  onAdd: (name: string, printName: string, saveToList: boolean) => void | Promise<void>;
}

export const AddCustomItem: React.FC<Props> = ({ onAdd }) => {
  const [name, setName] = useState('');
  const [printName, setPrintName] = useState('');
  const [saveToList, setSaveToList] = useState(true);

  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setName('');
    setPrintName('');
    await onAdd(trimmed, printName.trim(), saveToList);
  };

  // Enter adds the item instead of submitting the whole order form
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void add();
    }
  };

  const field = 'rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none';

  return (
    <div className="p-3 rounded-xl border border-zinc-800 bg-zinc-950/70 space-y-2 text-xs">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
        + Add Custom Accessory / Invoice Item
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown}
          placeholder="e.g. Double Dupatta, Face Veil, Velvet Pouch" className={`sm:col-span-5 ${field}`} />
        <input type="text" value={printName} onChange={(e) => setPrintName(e.target.value)} onKeyDown={onKeyDown}
          placeholder="Name for print (optional)" className={`sm:col-span-4 ${field}`} />
        <button type="button" onClick={add}
          className="sm:col-span-3 flex items-center justify-center gap-1 rounded-lg bg-[#C5A85C] text-black font-bold px-3 py-2 text-xs cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          <span>Add Item</span>
        </button>
      </div>
      <label className="inline-flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer">
        <input type="checkbox" checked={saveToList} onChange={(e) => setSaveToList(e.target.checked)} />
        <span>Also save to Collection Setup → List of Values (Invoice items) for future bookings</span>
      </label>
    </div>
  );
};
