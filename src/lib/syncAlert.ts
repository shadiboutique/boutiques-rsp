export const SYNC_ALERT = 'shadi-sync-alert';

export function syncAlert(message: string): void {
  window.dispatchEvent(new CustomEvent(SYNC_ALERT, { detail: message }));
}
