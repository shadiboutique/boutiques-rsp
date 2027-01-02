import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CloudImage } from './CloudImage';

interface Props { images: string[]; onChange: (images: string[]) => void }

/** Drag a photo (finger or mouse) to reorder; the first one is the main photo. */
export const SortableImages: React.FC<Props> = ({ images, onChange }) => {
  const [dragging, setDragging] = useState<number | null>(null);
  const from = useRef<number | null>(null);

  const move = (a: number, b: number) => {
    const next = [...images];
    next.splice(b, 0, ...next.splice(a, 1));
    onChange(next);
  };
  const stop = () => { from.current = null; setDragging(null); };

  return (
    <div className="space-y-1">
      <p className="text-[11px] text-zinc-400">Picture ko daba kar kheenchein. Pehli picture main hogi.</p>
      <div
        className="flex flex-wrap gap-2.5 pt-1"
        onPointerMove={(e) => {
          if (from.current === null) return;
          const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-photo]');
          const to = over ? Number(over.getAttribute('data-photo')) : from.current;
          if (to !== from.current) {
            move(from.current, to);
            from.current = to;
            setDragging(to);
          }
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
      >
        {images.map((url, idx) => (
          <div
            key={url.slice(-80) + url.length}
            data-photo={idx}
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              e.currentTarget.parentElement!.setPointerCapture(e.pointerId);
              from.current = idx;
              setDragging(idx);
            }}
            style={{ touchAction: 'none' }}
            className={`relative w-24 h-32 rounded-xl overflow-hidden border border-zinc-700 cursor-grab select-none transition-transform ${dragging === idx ? 'scale-110 shadow-2xl z-10' : ''}`}
          >
            <CloudImage src={url} alt={`Dress ${idx + 1}`} className="w-full h-full object-cover pointer-events-none" />
            {idx === 0 ? (
              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#C5A85C] text-black text-[9px] font-bold uppercase">Main</span>
            ) : (
              <button type="button" onClick={() => move(idx, 0)} className="absolute bottom-1 left-1 right-1 rounded bg-black/70 text-white text-[9px] font-bold py-0.5">Main banayein</button>
            )}
            <button type="button" title="Remove photo" onClick={() => onChange(images.filter((_, i) => i !== idx))} className="absolute top-1 right-1 p-1 rounded-full bg-black/80 text-rose-400">
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
