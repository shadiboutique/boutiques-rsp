export const MODE_KEY = 'shadi_twice_daily';
export const DAY_KEY = 'shadi_last_daily_sync';

export function read(key: string): string {
  try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
}
export function write(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}
export const isTwiceDaily = () => read(MODE_KEY) === '1';
