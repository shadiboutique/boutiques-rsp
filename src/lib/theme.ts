import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

export type Mode = 'dark' | 'light';
export interface Look { palette: string; mode: Mode; colors?: string[] }

export const CUSTOM_DEFAULT = ['#641B2B', '#C6A15B', '#641B2B']; // main, highlight, background tint

const isHex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const channels = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (v: number[]) => '#' + v.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
const blend = (a: string, b: string, part: number) => toHex(channels(a).map((n, i) => n * part + channels(b)[i] * (1 - part)));
const luminance = (c: string) => {
  const [r, g, b] = channels(c).map((n) => (n / 255 <= 0.03928 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Turns three freely chosen colours into a palette that keeps text readable. */
function customPalette(colors: string[] = []): [string, string, string, string, string, string] {
  let [main, accent, tint] = CUSTOM_DEFAULT.map((d, i) => (isHex(colors[i]) ? colors[i] : d));
  while (luminance(main) > 0.15) main = blend(main, '#000000', 0.9); // white button text stays readable
  while (luminance(accent) < 0.35) accent = blend(accent, '#ffffff', 0.9); // readable on dark surfaces
  return ['Custom', main, accent, blend(tint, '#08080a', 0.12), blend(tint, '#141418', 0.2), blend(tint, '#ffffff', 0.08)];
}

const isPalette = (id: string) => id === 'custom' || Object.prototype.hasOwnProperty.call(PALETTES, id);

function toLook(data: any): Look | null {
  if (!data || !isPalette(data.palette)) return null;
  const look: Look = { palette: data.palette, mode: data.mode === 'light' ? 'light' : 'dark' };
  if (Array.isArray(data.colors)) look.colors = data.colors.filter(isHex).slice(0, 3);
  return look;
}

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

export function tokens({ palette, mode, colors }: Look): Record<string, string> {
  const [, primary, accent, bg, surface, lightBg] = palette === 'custom' ? customPalette(colors) : PALETTES[palette] ?? PALETTES.signature;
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
    const look = toLook(saved);
    if (look) return look;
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
      setDoc(doc(db, 'userPrefs', uid), { palette: look.palette, mode: look.mode, ...(look.colors ? { colors: look.colors } : {}) }),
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
      const look = toLook(data);
      if (look) {
        remember(look);
        applyLook(look);
      }
    } catch {
      // offline or rule not published yet: keep the device preference
    }
  });
}
