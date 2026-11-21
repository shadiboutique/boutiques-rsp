import React, { useEffect, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { checkServerHealth } from '../lib/adminApi';
import { Lock, Eye, EyeOff, KeyRound, Crown, ShieldCheck, AlertCircle, LogOut, MessageCircle } from 'lucide-react';

const SUPPORT_WHATSAPP_ROUTE = '/api/support/whatsapp';

export const AppLockScreen: React.FC = () => {
  const { settings, unlockApp, unlockMasterWithBackend, logout, firebaseUser, accountStatus, language } = useBoutique();
  const isCloudActive = Boolean(firebaseUser && accountStatus === 'active');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);

  useEffect(() => {
    void checkServerHealth().then((res) => setServerOnline(Boolean(res.ok)));
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const localRes = unlockApp(passwordInput);
    if (localRes.success) {
      setPasswordInput('');
      return;
    }

    setVerifying(true);
    try {
      const backendRes = await unlockMasterWithBackend(passwordInput);
      if (backendRes.success) {
        setPasswordInput('');
        return;
      }
      setErrorMsg(
        language === 'ur'
          ? 'غلط پاس ورڈ! براہ کرم درست پاس ورڈ درج کریں۔'
          : 'Invalid access password. Please enter a valid boutique credential.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#070709] p-4 overflow-y-auto">
      {/* Subtle Ambient Gold Radial Glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(197,168,92,0.12)_0%,transparent_65%)] pointer-events-none" />

      <div className="relative w-full max-w-md rounded-3xl border border-[#C5A85C]/40 bg-[#101115] p-6 sm:p-8 shadow-[0_25px_70px_rgba(0,0,0,0.85)] space-y-6">
        {/* Boutique Emblem & Owner */}
        <div className="text-center space-y-3">
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.businessName}
              className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-[#C5A85C]"
            />
          ) : (
            <div className="w-16 h-16 rounded-full border-2 border-[#C5A85C]/70 bg-black mx-auto flex items-center justify-center shadow-[0_0_25px_rgba(197,168,92,0.2)]">
              <Lock className="w-7 h-7 text-[#C5A85C]" />
            </div>
          )}

          <div>
            <div className="flex items-center justify-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[#C5A85C] font-cinzel">
              <Crown className="w-3.5 h-3.5" />
              <span>Protected Portal</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black font-cinzel tracking-wider text-gold-gradient mt-1">
              {settings.businessName || 'BOUTIQUE RSP'}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5 font-cinzel">
              Proprietor: <strong className="text-[#DFCA95]">{settings.ownerName || 'RANA ASIM'}</strong>
            </p>
          </div>
        </div>

        {/* Password Form */}
        <form onSubmit={handleUnlock} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5 font-cinzel">
              {language === 'ur' ? 'ایپ کھولنے کے لیے پاس ورڈ درج کریں' : 'Enter App Access Password'}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoFocus
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter counter PIN..."
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-10 pr-10 py-3 text-sm text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none tracking-wider"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={verifying}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#C5A85C] via-[#D4AF37] to-[#9E823E] text-black font-extrabold text-xs uppercase tracking-widest font-cinzel hover:brightness-110 active:scale-[0.99] transition shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {verifying
                ? 'Verifying...'
                : language === 'ur'
                ? 'پورٹل کھولیں'
                : 'Unlock Boutique System'}
            </span>
          </button>
        </form>

        <div className="pt-4 border-t border-zinc-800/80 space-y-3">
          {serverOnline !== false && (
            <a
              href={SUPPORT_WHATSAPP_ROUTE}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>WhatsApp Help</span>
            </a>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-center">
            <p className="text-[10px] text-zinc-500">
              {settings.appPasswords?.length || 1} authorized counter key(s) active.
            </p>
            {isCloudActive && (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-rose-300 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
