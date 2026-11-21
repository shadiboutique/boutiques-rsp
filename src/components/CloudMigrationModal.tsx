import React, { useState, useEffect } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import {
  scanLocalStorageData,
  inspectCloudShopCounts,
  buildPreMigrationBackupPayload,
  runLocalToCloudMigration,
  LocalDataSummary,
  CloudDataSummary,
  MigrationMode,
  MigrationProgress,
} from '../lib/migrationService';
import { getKarachiDateString } from '../lib/dateUtils';
import {
  CloudUpload,
  Download,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  Database,
  ShieldCheck,
} from 'lucide-react';

interface CloudMigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloudMigrationModal: React.FC<CloudMigrationModalProps> = ({ isOpen, onClose }) => {
  const { shopId, markMigrationDone } = useBoutique();
  const [localSummary, setLocalSummary] = useState<LocalDataSummary | null>(null);
  const [cloudSummary, setCloudSummary] = useState<CloudDataSummary | null>(null);
  const [mode, setMode] = useState<MigrationMode>('merge');
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<MigrationProgress | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLocalSummary(scanLocalStorageData());
    setCloudSummary(null);
    inspectCloudShopCounts(shopId)
      .then(setCloudSummary)
      .catch(() => {});
  }, [isOpen, shopId]);

  if (!isOpen) return null;

  const handleDownloadPreBackup = () => {
    const payload = buildPreMigrationBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BOUTIQUE_RSP_PRE_MIGRATION_${getKarachiDateString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupDownloaded(true);
  };

  const handleStartMigration = async () => {
    setRunning(true);
    try {
      const result = await runLocalToCloudMigration(shopId, mode, setProgress);
      if (result.failedItems.length === 0) {
        markMigrationDone();
      }
    } finally {
      setRunning(false);
    }
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C5A85C]/50 bg-[#101115] p-5 sm:p-6 shadow-2xl space-y-5 text-xs">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <CloudUpload className="w-5 h-5 text-[#C5A85C] shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-bold font-cinzel text-[#DFCA95]">
                Local-to-Cloud Data Migration Wizard
              </h3>
              <p className="text-[11px] text-zinc-400">
                Safely upload existing dresses, photos, clients, bookings, sales &amp; settings to shared shop cloud ({shopId}).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Local vs Cloud Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#16171B] space-y-1.5">
            <p className="font-bold text-[#DFCA95] flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
              <Database className="w-3.5 h-3.5" />
              <span>On This Device (Local)</span>
            </p>
            {localSummary ? (
              <div className="grid grid-cols-2 gap-y-1 text-[11px] text-zinc-300">
                <span>Products: <strong>{localSummary.products}</strong></span>
                <span>Bookings: <strong>{localSummary.bookings}</strong></span>
                <span>Clients: <strong>{localSummary.customers}</strong></span>
                <span>Sales: <strong>{localSummary.sales}</strong></span>
                <span>Payments: <strong>{localSummary.payments}</strong></span>
                <span>Local Photos: <strong>{localSummary.localImagesCount}</strong></span>
              </div>
            ) : (
              <p className="text-zinc-500">Scanning...</p>
            )}
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#16171B] space-y-1.5">
            <p className="font-bold text-emerald-300 flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Shared Shop Cloud</span>
            </p>
            {cloudSummary ? (
              <div className="grid grid-cols-2 gap-y-1 text-[11px] text-zinc-300">
                <span>Products: <strong>{cloudSummary.products}</strong></span>
                <span>Bookings: <strong>{cloudSummary.bookings}</strong></span>
                <span>Clients: <strong>{cloudSummary.customers}</strong></span>
                <span>Sales: <strong>{cloudSummary.sales}</strong></span>
                <span className="col-span-2 text-zinc-400">
                  Settings synced: <strong>{cloudSummary.hasSettings ? 'Yes' : 'Not yet'}</strong>
                </span>
              </div>
            ) : (
              <p className="text-zinc-500">Checking cloud counts...</p>
            )}
          </div>
        </div>

        {/* Step 1: Safety Backup */}
        <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-bold text-amber-200">Step 1: Download Pre-Migration Backup (Recommended)</p>
            <p className="text-[11px] text-amber-300/80">
              Save an untouched JSON copy of this device&apos;s boutique records before uploading.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadPreBackup}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-black font-bold text-xs shrink-0 hover:brightness-110 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{backupDownloaded ? 'Backup Saved ✓' : 'Save JSON Backup'}</span>
          </button>
        </div>

        {/* Step 2: Reconciliation Mode */}
        <div className="space-y-2">
          <p className="font-bold text-zinc-300">Step 2: Choose Conflict Reconciliation Mode</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label
              className={`p-3 rounded-xl border cursor-pointer transition ${
                mode === 'merge' ? 'border-[#C5A85C] bg-[#C5A85C]/12' : 'border-zinc-800 bg-zinc-900/60'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-white">
                <input
                  type="radio"
                  checked={mode === 'merge'}
                  onChange={() => setMode('merge')}
                  className="text-[#C5A85C]"
                />
                <span>Safe Merge (Recommended)</span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-1 pl-5">
                Uploads missing records &amp; photos without overwriting newer existing cloud records.
              </p>
            </label>

            <label
              className={`p-3 rounded-xl border cursor-pointer transition ${
                mode === 'replace_cloud' ? 'border-[#C5A85C] bg-[#C5A85C]/12' : 'border-zinc-800 bg-zinc-900/60'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-white">
                <input
                  type="radio"
                  checked={mode === 'replace_cloud'}
                  onChange={() => setMode('replace_cloud')}
                  className="text-[#C5A85C]"
                />
                <span>Upload &amp; Overwrite Matching IDs</span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-1 pl-5">
                Pushes every local record to cloud (preserves original IDs, timestamps &amp; links).
              </p>
            </label>
          </div>
        </div>

        {/* Progress Report */}
        {progress && (
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#DFCA95]">{progress.phase}</span>
              <span className="font-mono text-white font-bold">
                {progress.completed} / {progress.total} ({pct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-zinc-900 overflow-hidden border border-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-[#C5A85C] to-emerald-400 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-400">
              Images uploaded to Firebase Storage: <strong className="text-white">{progress.imagesUploaded}</strong>
            </p>
            {progress.failedItems.length > 0 && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1 max-h-28 overflow-y-auto">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{progress.failedItems.length} item(s) failed — you can click Retry safely:</span>
                </div>
                {progress.failedItems.slice(0, 5).map((f, i) => (
                  <p key={i} className="text-[10px]">
                    • {f.collection}/{f.id}: {f.error}
                  </p>
                ))}
              </div>
            )}
            {progress.failedItems.length === 0 && !running && progress.completed > 0 && (
              <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                <CheckCircle2 className="w-4 h-4" />
                <span>All records verified in Cloud Firestore!</span>
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-zinc-800">
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white font-semibold cursor-pointer disabled:opacity-40"
          >
            {progress && !running && progress.failedItems.length === 0 ? 'Done' : 'Close'}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={handleStartMigration}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 cursor-pointer disabled:opacity-60"
          >
            {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
            <span>
              {running
                ? 'Migrating...'
                : progress && progress.failedItems.length > 0
                ? 'Retry Migration'
                : 'Start Cloud Migration'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
