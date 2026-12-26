import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

export type Mode = 'dark' | 'light';
export interface Look { palette: string; mode: Mode }

/** [name, primary, accent, dark background, dark surface, light background] */
export const PALETTES: Record<string, [string, string, string, string, string, string]> = {
  signature: ['Shadi Signature', '#641B2B', '#C6A15B', '#111114', '#21151A', '#F4EFE6'],
  sapphire: ['Sapphire', '#1F3A93', '#B8C7E0', '#070D1F', '#101B38', '#F1F4FA'],
  rubellite: ['Rubellite', '#8E1045', '#F08BB0', '#17060E', '#2A0D1B', '#FBF0F4'],
  topaz: ['Topaz', '#8A5A12', '#E8BD6A', '#15100A', '#261D11', '#FAF4E8'],
  amethyst: ['Amethyst', '#4C2A85', '#C3A9F5', '#0F0A1C', '#1D1434', '#F5F2FC'],
  aquamarine: ['Aquamarine', '#0B5D66', '#5FE0D6', '#04161A', '#0B272D', '#EEF9F9'],
  peridot: ['Peridot', '#3F5A1C', '#C6E45A', '#0E1208', '#1B2310', '#F5F8EC'],
  onyx: ['Onyx', '#3A3A42', '#D4D4D8', '#0A0A0B', '#18181B', '#F2F2F3'],
  diamond: ['Diamond', '#475366', '#CBD5E1', '#14161A', '#20242B', '#FFFFFF'],
};

export const DEFAULT_LOOK: Look = { palette: 'signature', mode: 'dark' };
const KEY = 'shadi_look';

export function tokens({ palette, mode }: Look): Record<string, string> {
  const [, primary, accent, bg, surface, lightBg] = PALETTES[palette] ?? PALETTES.signature;
  const dark = mode === 'dark';
  const text = dark ? '#F4EFE6' : '#1C1518';
  const surf = dark ? surface : '#FFFFFF';
  const mix = (a: string, n: number, b: string) => `color-mix(in srgb, ${a} ${n}%, ${b})`;
  return {
    '--color-background': dark ? bg : lightBg,
    '--color-surface': surf,
    '--color-surface-secondary': mix(primary, dark ? 22 : 7, surf),
    '--color-primary': primary,
    '--color-primary-hover': mix(primary, 82, dark ? '#fff' : '#000'),
    '--color-accent': accent,
    '--color-accent-text': dark ? accent : primary,
    '--color-text': text,
    '--color-text-secondary': mix(text, 68, surf),
    '--color-border': mix(dark ? accent : primary, 24, 'transparent'),
    '--color-sidebar': dark ? mix(primary, 18, bg) : mix(primary, 6, '#fff'),
    '--color-sidebar-text': text,
    '--color-success': dark ? '#4ADE9A' : '#0B6B45',
    '--color-warning': dark ? '#FBBF45' : '#8A5300',
    '--color-danger': dark ? '#FB7185' : '#B4123A',
    '--color-input-background': dark ? mix(bg, 70, surface) : '#FFFFFF',
    '--color-overlay': 'rgba(0,0,0,.6)',
  };
}

export function getLook(): Look {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved && PALETTES[saved.palette]) return { palette: saved.palette, mode: saved.mode === 'light' ? 'light' : 'dark' };
    if (localStorage.getItem('shadi_theme') === 'light') return { ...DEFAULT_LOOK, mode: 'light' };
  } catch {
    // storage blocked or damaged: use the default
  }
  return DEFAULT_LOOK;
}

/** Shows a look without saving it (used for live preview). */
export function applyLook(look: Look): void {
  const root = document.documentElement;
  root.dataset.theme = look.mode;
  root.dataset.palette = look.palette;
  Object.entries(tokens(look)).forEach(([k, v]) => root.style.setProperty(k, v));
}

function remember(look: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // lasts for this visit only
  }
}

/** Saves on this device and, when signed in, in this user's own preference document. */
export async function saveLook(look: Look): Promise<'cloud' | 'device'> {
  applyLook(look);
  remember(look);
  const uid = auth.currentUser?.uid;
  if (!uid) return 'device';
  try {
    await Promise.race([
      setDoc(doc(db, 'userPrefs', uid), { palette: look.palette, mode: look.mode }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000)),
    ]);
    return 'cloud';
  } catch {
    return 'device';
  }
}

export function startTheme(): void {
  applyLook(getLook());
  onAuthStateChanged(auth, async (user) => {
    if (!user) return;
    try {
      const data = (await getDoc(doc(db, 'userPrefs', user.uid))).data();
      if (data && PALETTES[data.palette]) {
        const look: Look = { palette: data.palette, mode: data.mode === 'light' ? 'light' : 'dark' };
        remember(look);
        applyLook(look);
      }
    } catch {
      // offline or rule not published yet: keep the device preference
    }
  });
}
