import React, { useEffect, useRef, useState } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { applyLook, DEFAULT_LOOK, getLook, Look, PALETTES, saveLook, tokens } from '../lib/theme';

/** Theme Customizer (kept under the old name so Settings needs no change). */
export const ThemeToggle: React.FC = () => {
  const [look, setLook] = useState<Look>(getLook);
  const [note, setNote] = useState('');
  const dirty = useRef(false);

  // Leaving Settings without pressing Apply restores the saved theme
  useEffect(() => () => { if (dirty.current) applyLook(getLook()); }, []);

  const preview = (next: Look) => {
    dirty.current = true;
    setLook(next);
    setNote('Preview only. Press Apply to keep it.');
    applyLook(next);
  };
  const save = async (next: Look) => {
    dirty.current = false;
    setLook(next);
    setNote('Saving…');
    const where = await saveLook(next);
    setNote(where === 'cloud' ? 'Saved to your account.' : 'Saved on this device.');
  };

  return (
    <section className="theme-box mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <h3 className="text-lg font-bold">Theme Customizer</h3>
        <div className="flex gap-2">
          {(['light', 'dark'] as const).map((mode) => (
            <button key={mode} type="button" aria-pressed={look.mode === mode} onClick={() => preview({ ...look, mode })} className="theme-chip">
              {mode === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              {mode === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </div>
      </div>
      <div className="theme-grid">
        {Object.entries(PALETTES).map(([id, p]) => {
          const t = tokens({ palette: id, mode: look.mode });
          const on = look.palette === id;
          return (
            <button key={id} type="button" aria-pressed={on} onClick={() => preview({ ...look, palette: id })}
              className={`theme-card ${id === 'signature' ? 'flagship' : ''}`}>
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
              <span className="flex gap-1">
                {[p[1], p[2], p[3], p[5]].map((c, n) => <u key={n} style={{ background: c }} />)}
              </span>
              {id === 'signature' && <small>Official default</small>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <button type="button" className="theme-apply" onClick={() => save(look)}>Apply Theme</button>
        <button type="button" className="theme-chip" onClick={() => save(DEFAULT_LOOK)}>Reset to Default</button>
        <span role="status" className="text-xs opacity-70">{note}</span>
      </div>
    </section>
  );
};
