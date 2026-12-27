import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { doc, getDocFromServer, waitForPendingWrites } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DailySyncSettings } from './DailySync';
import { useBoutique } from '../context/BoutiqueContext';

const within = <T,>(ms: number, job: Promise<T>) =>
  Promise.race([job, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

export const SyncTools: React.FC = () => {
  const { firebaseUser, shopId, cloudSyncEnabled } = useBoutique();
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  // Reloads and picks up a new version; saved and unsent data is left untouched
  const refresh = async () => {
    setBusy(true);
    try {
      const workers = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await within(4000, Promise.all(workers.map((w) => w.update())));
    } catch {
      // offline or slow: a plain reload is still useful
    }
    window.location.reload();
  };

  const check = async () => {
    if (!navigator.onLine) return setResult('Internet band hai.');
    if (!firebaseUser) return setResult('Cloud login nahi hai. "Cloud Sign In" se login karein.');
    if (!cloudSyncEnabled) return setResult('Cloud Sync OFF hai. Isay ON karein.');
    setResult('Check ho raha hai…');
    try {
      await within(8000, getDocFromServer(doc(db, 'shops', shopId)));
    } catch (err: any) {
      return setResult(`Cloud se data nahi parha ja saka: ${err?.code ?? err?.message}`);
    }
    try {
      await within(8000, waitForPendingWrites(db));
      setResult('Cloud se rabta theek hai aur koi data bhejna baqi nahi.');
    } catch {
      setResult('Is device ka kuch data abhi cloud par nahi gaya.');
    }
  };

  return (
    <section className="theme-box mb-5">
      <h3 className="text-lg font-bold mb-2">App Refresh & Sync</h3>
      <p className="text-xs opacity-80 break-all">
        Login: {firebaseUser?.email ?? 'Cloud login nahi'}
        <br />
        Shop ID: {shopId || '-'} · Cloud Sync: {cloudSyncEnabled ? 'ON' : 'OFF'}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
        <button type="button" onClick={refresh} disabled={busy} className="theme-apply flex items-center justify-center gap-2">
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Refresh App
        </button>
        <button type="button" onClick={check} className="theme-chip justify-center">Check Sync</button>
      </div>
      <DailySyncSettings />
      {result && <p role="status" className="text-xs font-bold mt-2 break-words">{result}</p>}
    </section>
  );
};
