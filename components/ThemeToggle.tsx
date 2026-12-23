import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, getTheme, Theme } from '../lib/theme';

export const ThemeToggle: React.FC = () => {
  const [theme, setTheme] = useState<Theme>(getTheme);
  const choose = (t: Theme) => {
    applyTheme(t);
    setTheme(t);
  };
  return (
    <div className="flex gap-2 mb-4">
      {(['dark', 'light'] as const).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => choose(t)}
          className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border font-bold text-sm ${
            theme === t ? 'border-[#C5A85C] bg-[#C5A85C] text-black' : 'border-zinc-700 text-zinc-300'
          }`}
        >
          {t === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          {t === 'dark' ? 'Dark' : 'Light'}
        </button>
      ))}
    </div>
  );
};
