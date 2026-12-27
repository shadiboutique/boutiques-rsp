import React, { useCallback, useEffect, useRef, useState } from 'react';
import { waitForPendingWrites } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useBoutique } from '../context/BoutiqueContext';
import { DAY_KEY, isTwiceDaily, MODE_KEY, read, write } from '../lib/dailySync';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Turns cloud sync on, sends and receives, then turns it off again. */
function useSyncOnce() {
  const { setCloudSyncEnabled } = useBoutique();
  return useCallback(async (): Promise<string> => {
    if (!navigator.onLine) return 'Internet band hai. Data is device par mehfooz hai.';
    const on = await setCloudSyncEnabled(true);
    if (!on.success) return `Sync nahi hua: ${on.error}`;
    await wait(20000); // time to receive changes from the other phone
    const sent = await Promise.race([
      waitForPendingWrites(db).then(() => true),
      wait(30000).then(() => false),
    ]);
    if (!sent) return 'Sync abhi mukammal nahi hua. App band na karein, thori der baad dobara try karein.';
    await setCloudSyncEnabled(false);
    write(DAY_KEY, new Date().toDateString());
    return 'Sync mukammal ho gaya.';
  }, [setCloudSyncEnabled]);
}

/** Runs the first sync of the day when the app is opened. */
export const DailySync: React.FC = () => {
  const { firebaseUser, shopId } = useBoutique();
  const syncOnce = useSyncOnce();
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !firebaseUser || !shopId) return;
    if (!isTwiceDaily() || read(DAY_KEY) === new Date().toDateString()) return;
    started.current = true;
    const id = window.setTimeout(() => void syncOnce(), 4000);
    return () => { window.clearTimeout(id); started.current = false; };
  }, [firebaseUser, shopId, syncOnce]);
  return null;
};

export const DailySyncSettings: React.FC = () => {
  const { setCloudSyncEnabled, pendingCloudChanges } = useBoutique();
  const syncOnce = useSyncOnce();
  const [on, setOn] = useState(isTwiceDaily);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    const next = !on;
    const result = await setCloudSyncEnabled(!next);
    if (!result.success) return setNote(result.error ?? 'Tabdeeli nahi ho saki.');
    write(MODE_KEY, next ? '1' : '0');
    setOn(next);
    setNote(next ? 'Ab data sirf din ke pehle open aur Sync button par sync hoga.' : 'Live sync wapas ON hai.');
  };

  const run = async () => {
    setBusy(true);
    setNote('Sync ho raha hai, taqreeban 20 seconds…');
    setNote(await syncOnce());
    setBusy(false);
  };

  return (
    <div className="mt-3">
      <button type="button" aria-pressed={on} onClick={toggle} disabled={busy} className="theme-chip w-full justify-center">
        Din mein 2 dafa sync: {on ? 'ON' : 'OFF'}
      </button>
      {on && (
        <button type="button" onClick={run} disabled={busy} className="theme-apply w-full mt-2">
          Dukaan band karne se pehle Sync karein ({pendingCloudChanges} baqi)
        </button>
      )}
      {note && <p role="status" className="text-xs font-bold mt-2">{note}</p>}
    </div>
  );
};
