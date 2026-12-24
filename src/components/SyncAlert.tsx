import React, { useEffect, useState } from 'react';
import { SYNC_ALERT } from '../lib/syncAlert';

export function SyncAlert() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    const show = (e: Event) => setMessage((e as CustomEvent<string>).detail);
    window.addEventListener(SYNC_ALERT, show);
    return () => window.removeEventListener(SYNC_ALERT, show);
  }, []);
  if (!message) return null;
  return (
    <div role="alert" style={{ position: 'fixed', left: 8, right: 8, bottom: 8, zIndex: 9999, background: '#b00020', color: '#fff', padding: 12, borderRadius: 12, fontSize: 13, wordBreak: 'break-word' }}>
      <strong>Data sync nahi hua: </strong>{message}
      <button type="button" onClick={() => setMessage('')} style={{ marginLeft: 12, textDecoration: 'underline', color: '#fff' }}>Band karein</button>
    </div>
  );
}
