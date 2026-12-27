import { isTwiceDaily } from './dailySync';
export const SYNC_ALERT = 'shadi-sync-alert';

export function syncAlert(message: string): void {
  // In twice-a-day mode, sync being off is expected
  if (isTwiceDaily() && message.includes('Cloud Sync OFF')) return;
  window.dispatchEvent(new CustomEvent(SYNC_ALERT, { detail: message }));
}
