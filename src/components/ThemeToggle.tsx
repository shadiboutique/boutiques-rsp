import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Moon, Palette, Sun } from 'lucide-react';
import { applyLook, CUSTOM_DEFAULT, getLook, Look, PALETTES, saveLook, tokens } from '../lib/theme';

/** Appearance settings (kept under the old name so Settings needs no change). Every choice applies at once. */
export const ThemeToggle: React.FC = () => {
  const [look, setLook] = useState<Look>(getLook);
  const [open, setOpen] = useState<'' | 'more' | 'custom'>('');
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<Look | null>(null);

  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current) void saveLook(pending.current);
    pending.current = null;
  };
  useEffect(() => flush, []);

  // Shows at once; saves shortly after, so dragging a colour picker does not write repeatedly
  const choose = (next: Look) => {
    setLook(next);
    applyLook(next);
    pending.current = next;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 500);
  };

  const colors = look.colors ?? CUSTOM_DEFAULT;
  const section = (id: 'more' | 'custom', label: string) => (
    <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)} className="theme-chip w-full justify-between mt-3">
      <span className="flex items-center gap-2"><Palette className="w-4 h-4" /> {label}</span>
      <ChevronDown className={`w-4 h-4 transition-transform ${open === id ? 'rotate-180' : ''}`} />
    </button>
  );

  return (
    <section className="theme-box mb-5">
      <h3 className="text-lg font-bold mb-3">Appearance</h3>
      <div className="grid grid-cols-2 gap-2">
        {(['light', 'dark'] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={look.mode === mode} onClick={() => choose({ ...look, mode })} className="theme-chip justify-center">
            {mode === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            {mode === 'dark' ? 'Dark' : 'Light'}
          </button>
        ))}
      </div>

      {section('more', 'More Themes')}
      {open === 'more' && (
        <div className="theme-grid mt-3">
          {Object.entries(PALETTES).map(([id, p]) => {
            const t = tokens({ palette: id, mode: look.mode });
            const on = look.palette === id;
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => choose({ ...look, palette: id })} className="theme-card">
                <span className="theme-mini" style={{ background: t['--color-background'] }}>
                  <i style={{ background: t['--color-sidebar'] }} />
                  <span>
                    <b style={{ background: p[1] }} />
                    <em style={{ background: t['--color-surface'] }} />
                    <em style={{ background: t['--color-surface-secondary'] }} />
                  </span>
                </span>
                <span className="flex items-center justify-between gap-1 text-xs font-bold">
                  {p[0]} {on && <Check className="w-4 h-4" />}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {section('custom', 'Custom Theme')}
      {open === 'custom' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
          {['Main / Buttons', 'Highlight', 'Background'].map((label, n) => (
            <label key={label} className="theme-chip justify-between cursor-pointer">
              {label}
              <input
                type="color"
                className="theme-picker"
                value={colors[n]}
                onChange={(e) => choose({ ...look, palette: 'custom', colors: colors.map((c, i) => (i === n ? e.target.value : c)) })}
              />
            </label>
          ))}
        </div>
      )}
    </section>
  );
};
