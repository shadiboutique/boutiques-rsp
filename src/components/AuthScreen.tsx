import React, { useEffect, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { checkServerHealth, verifyMasterLockBackend } from '../lib/adminApi';
import { FIREBASE_CONFIG } from '../lib/firebase';
import {
  Crown,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Store,
  User,
  Phone,
  LogOut,
  Globe,
  RefreshCw,
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';

const CoutureAtelierCanvas = React.lazy(() => import('./CoutureAtelierCanvas').then((m) => ({ default: m.CoutureAtelierCanvas })));

const SUPPORT_WHATSAPP_ROUTE = '/api/support/whatsapp';

interface AuthScreenProps {
  onOpenWebsite?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onOpenWebsite }) => {
  const {
    settings,
    accountStatus,
    firebaseUser,
    authLoading,
    authError,
    clearAuthError,
    loginWithEmail,
    loginWithGoogle,
    loginWithMasterCodeOrPassword,
    sendPasswordReset,
    bootstrapOwnerAccount,
    logout,
  } = useBoutique();

  const [mode, setMode] = useState<'local' | 'login' | 'reset' | 'owner_setup'>('local');
  const [localAccessCode, setLocalAccessCode] = useState('');
  const [showLocalAccessCode, setShowLocalAccessCode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [providerHint, setProviderHint] = useState(false);

  // First-time Owner bootstrap states (gated by server-side Master Registration Lock)
  const [masterCode, setMasterCode] = useState('');
  const [showMasterCode, setShowMasterCode] = useState(false);
  const [shopName, setShopName] = useState(settings.businessName || 'BOUTIQUE RSP');
  const [ownerName, setOwnerName] = useState(settings.ownerName || 'RANA ASIM');
  const [ownerPhone, setOwnerPhone] = useState(settings.phone || '+92 300 1234567');
  const [setupEmail, setSetupEmail] = useState('boutiquersp@gmail.com');
  const [setupPassword, setSetupPassword] = useState('');
  const [verifyingLock, setVerifyingLock] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const liveHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${FIREBASE_CONFIG.projectId}/authentication/settings`;

  // Quietly pre-warm the backend API on mount & detect static hosting (e.g. GitHub Pages)
  useEffect(() => {
    void checkServerHealth().then((res) => {
      setServerOnline(Boolean(res.ok));
    });
  }, []);

  const handleCopyHostname = async () => {
    if (!liveHostname) return;
    try {
      await navigator.clipboard.writeText(liveHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleLocalAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    setProviderHint(false);
    clearAuthError();

    const res = await loginWithMasterCodeOrPassword(localAccessCode);
    if (!res.success && res.error) {
      setLocalError(res.error);
    } else {
      setLocalAccessCode('');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    setProviderHint(false);
    clearAuthError();

    const res = await loginWithEmail(email, password, rememberMe);
    if (!res.success && res.error) {
      setLocalError(res.error);
      if (res.error.includes('Email/Password sign-in is disabled')) {
        setProviderHint(true);
      }
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    setSuccessMsg(null);
    clearAuthError();
    const res = await loginWithGoogle(rememberMe);
    if (!res.success && res.error) {
      setLocalError(res.error);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    const res = await sendPasswordReset(email);
    if (res.success) {
      setSuccessMsg(`Password reset email sent to ${email.trim()}. Check your inbox and spam folder.`);
    } else {
      setLocalError(res.error || 'Failed to send reset email.');
    }
  };

  const handleOwnerBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    setProviderHint(false);

    if (!masterCode.trim()) {
      setLocalError('Master Registration Lock code is required.');
      return;
    }
    if (setupPassword.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }

    setVerifyingLock(true);
    try {
      const lockCheck = await verifyMasterLockBackend(masterCode);
      if (!lockCheck.ok || !lockCheck.masterToken) {
        setLocalError(lockCheck.error || 'Invalid Master Registration Lock verification.');
        return;
      }

      const res = await bootstrapOwnerAccount({
        masterToken: lockCheck.masterToken,
        shopName,
        ownerName,
        email: setupEmail,
        password: setupPassword,
        phone: ownerPhone,
      });

      if (!res.success) {
        setLocalError(res.error || 'Owner registration could not complete.');
        if (res.needsProviderHint) setProviderHint(true);
      } else {
        setMasterCode('');
        setSetupPassword('');
        setSuccessMsg('Boutique Owner account registered & cloud shop initialized!');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to reach verification server. Please retry.');
    } finally {
      setVerifyingLock(false);
    }
  };

  // Deactivated / Unauthorized screen when signed in to Firebase Auth without active shop access
  if (firebaseUser && (accountStatus === 'deactivated' || accountStatus === 'no_shop')) {
    return (
      <div className="neo-auth min-h-screen bg-[#070709] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-rose-500/40 bg-[#101115] p-6 sm:p-8 shadow-2xl space-y-5 text-center">
          <div className="w-16 h-16 rounded-full border border-rose-500/40 bg-rose-500/10 mx-auto flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-rose-400" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-black font-cinzel text-[#DFCA95]">
              {settings.businessName || 'BOUTIQUE RSP'}
            </h1>
            <h2 className="text-sm font-bold text-rose-300 uppercase tracking-wider">
              {accountStatus === 'deactivated'
                ? 'Account Deactivated'
                : 'No Active Boutique Membership'}
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Signed in as <strong className="text-white">{firebaseUser.email}</strong>.
              {accountStatus === 'deactivated'
                ? ' Your account has been deactivated by the Boutique Owner. Please contact the Owner to restore access.'
                : ' This Google/Email account is not yet assigned to this boutique shop. Ask the Owner to register your email inside Boutique Settings → User Management, or initialize the Owner shop below if this is a brand-new setup.'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            {accountStatus === 'no_shop' && (
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  setMode('owner_setup');
                }}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold text-xs cursor-pointer"
              >
                First-Time Owner Shop Setup
              </button>
            )}
            <button
              type="button"
              onClick={logout}
              className="w-full py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#C5A85C]" />
              <span>Sign Out &amp; Switch Account</span>
            </button>

            <a
              href={SUPPORT_WHATSAPP_ROUTE}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400" />
              <span>WhatsApp Help</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const displayError = localError || authError;

  return (
    <div className="neo-auth min-h-screen bg-[#070709] text-[#EDE8DF] flex items-center justify-center p-4 relative overflow-x-hidden">
      <div className="fixed inset-0 pointer-events-none opacity-80">
        <React.Suspense fallback={null}><CoutureAtelierCanvas
          variant="auth"
          fabricPalette="crimson"
          dressCategory={settings.showcase3D?.defaultCategory || 'Bridal Wear'}
        /></React.Suspense>
      </div>
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(7,7,9,0.25)_0%,rgba(7,7,9,0.82)_75%)] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#C5A85C]/45 bg-[#101115]/95 p-6 sm:p-8 shadow-[0_25px_80px_rgba(0,0,0,0.88)] space-y-6">
        {/* Boutique Brand Header */}
        <div className="text-center space-y-2.5">
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={settings.businessName}
              className="w-16 h-16 rounded-full object-cover mx-auto border-2 border-[#C5A85C]"
            />
          ) : (
            <div className="w-14 h-14 rounded-full border-2 border-[#C5A85C] bg-black mx-auto flex items-center justify-center shadow-[0_0_25px_rgba(197,168,92,0.2)]">
              <Crown className="w-7 h-7 text-[#C5A85C]" />
            </div>
          )}

          <div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-[#C5A85C] font-cinzel">
              Cloud Boutique Portal
            </p>
            <h1 className="text-2xl font-black font-cinzel tracking-wider text-gold-gradient mt-0.5">
              {settings.businessName || 'BOUTIQUE RSP'}
            </h1>
            <p className="text-[11px] text-zinc-400">
              Luxury Bridal Rental, Sales &amp; Custom Orders • {settings.ownerName || 'RANA ASIM'}
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-zinc-900/90 border border-zinc-800 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setMode('local');
              setLocalError(null);
              setSuccessMsg(null);
            }}
            className={`py-2 px-1.5 rounded-lg font-bold transition cursor-pointer ${
              mode === 'local'
                ? 'bg-[#C5A85C] text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Master / PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setLocalError(null);
              setSuccessMsg(null);
            }}
            className={`py-2 px-1.5 rounded-lg font-bold transition cursor-pointer ${
              mode === 'login' || mode === 'reset'
                ? 'bg-[#C5A85C] text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Cloud Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('owner_setup');
              setLocalError(null);
              setSuccessMsg(null);
            }}
            className={`py-2 px-1.5 rounded-lg font-bold transition cursor-pointer ${
              mode === 'owner_setup'
                ? 'bg-[#C5A85C] text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Cloud Setup
          </button>
        </div>

        {/* Error / Success Banners */}
        {displayError && (
          <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{displayError}</span>
            </div>
            {(displayError.includes('unauthorized-domain') ||
              displayError.includes('not authorized in Firebase Authentication')) &&
              liveHostname && (
                <div className="ml-6 p-2.5 rounded-lg bg-black/40 border border-amber-500/35 text-amber-200 space-y-2 text-[11px]">
                  <p className="leading-relaxed">
                    Add your live hostname to <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>:
                  </p>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[#F1D78A] font-mono truncate">
                      {liveHostname}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyHostname}
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedDomain ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedDomain ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <a
                    href={firebaseAuthSettingsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#DFCA95] hover:underline font-bold"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Firebase Authorized Domains Settings</span>
                  </a>
                </div>
              )}
            {providerHint && (
              <p className="text-[11px] text-amber-300 pl-6">
                Open Firebase Console → Authentication → Sign-in method → Enable <strong>Email/Password</strong> and try again.
              </p>
            )}
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* MASTER CODE / APP PASSWORD LOCAL LOGIN */}
        {mode === 'local' && (
          <form onSubmit={handleLocalAccessSubmit} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl border border-[#C5A85C]/30 bg-[#C5A85C]/10 text-[11px] text-[#DFCA95] leading-relaxed">
              Enter your <strong>Master Code</strong> or configured <strong>App Password</strong> to start using the boutique immediately. You can connect Firebase / Firestore storage anytime inside <strong>App Settings</strong> when starting a new shop.
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                Master Code or App Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type={showLocalAccessCode ? 'text' : 'password'}
                  required
                  autoFocus
                  value={localAccessCode}
                  onChange={(e) => setLocalAccessCode(e.target.value)}
                  placeholder="Enter Master Code or Password..."
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-10 pr-10 py-3 text-sm text-white tracking-wider placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowLocalAccessCode(!showLocalAccessCode)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label={showLocalAccessCode ? 'Hide code' : 'Show code'}
                >
                  {showLocalAccessCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C5A85C] via-[#D4AF37] to-[#9E823E] text-black font-extrabold text-xs uppercase tracking-widest font-cinzel hover:brightness-110 transition shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {authLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{authLoading ? 'Verifying...' : 'Open Boutique Portal'}</span>
            </button>
          </form>
        )}

        {/* LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@boutiquersp.com"
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password..."
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-10 pr-10 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                />
                <span>Remember session on this device</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setLocalError(null);
                  setSuccessMsg(null);
                }}
                className="text-[#DFCA95] hover:underline font-semibold cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C5A85C] via-[#D4AF37] to-[#9E823E] text-black font-extrabold text-xs uppercase tracking-widest font-cinzel hover:brightness-110 transition shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {authLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>{authLoading ? 'Signing In...' : 'Sign In to Boutique'}</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-zinc-800" />
              <span className="shrink mx-3 text-[10px] uppercase text-zinc-500">or</span>
              <div className="flex-grow border-t border-zinc-800" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={authLoading}
              className="w-full py-2.5 rounded-xl border border-zinc-700 bg-[#17181D] hover:bg-zinc-800 text-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              <Globe className="w-4 h-4 text-[#C5A85C]" />
              <span>Continue with Google Account</span>
            </button>
          </form>
        )}

        {/* PASSWORD RESET FORM */}
        {mode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="space-y-4 text-xs">
            <p className="text-zinc-400 text-[11px] leading-relaxed">
              Enter your registered boutique email address. Firebase will send a secure password reset link.
            </p>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1.5">
                Registered Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@boutiquersp.com"
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-10 pr-3.5 py-2.5 text-sm text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode('login')}
                className="flex-1 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 font-semibold cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={authLoading}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold cursor-pointer disabled:opacity-60"
              >
                {authLoading ? 'Sending...' : 'Send Reset Link'}
              </button>
            </div>
          </form>
        )}

        {/* FIRST-TIME OWNER BOOTSTRAP FORM */}
        {mode === 'owner_setup' && (
          <form onSubmit={handleOwnerBootstrap} className="space-y-3 text-xs">
            <div className="p-2.5 rounded-xl border border-[#C5A85C]/30 bg-[#C5A85C]/10 text-[11px] text-[#DFCA95]">
              Initialize the shared Cloud Database &amp; primary Owner account. Requires your private Master Registration Code verified on the backend.
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">Boutique Name</label>
              <div className="relative">
                <Store className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-9 pr-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">Owner Full Name *</label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-9 pr-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">Phone</label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                  <input
                    type="text"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-9 pr-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">Owner Login Email *</label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-9 pr-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">Account Password (min 6 chars) *</label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#C5A85C]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Create strong Owner password..."
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] pl-9 pr-9 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-amber-300 mb-1 font-bold uppercase tracking-wider">
                Secret Master Registration Code *
              </label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-amber-400" />
                <input
                  type={showMasterCode ? 'text' : 'password'}
                  required
                  value={masterCode}
                  onChange={(e) => setMasterCode(e.target.value)}
                  placeholder="Enter secret registration code..."
                  className="w-full rounded-xl border border-amber-500/40 bg-[#17181D] pl-9 pr-9 py-2 text-white tracking-widest focus:border-[#C5A85C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowMasterCode(!showMasterCode)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showMasterCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading || verifyingLock}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-extrabold text-xs uppercase tracking-wider hover:brightness-110 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {(authLoading || verifyingLock) ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>{verifyingLock || authLoading ? 'Verifying & Creating Shop...' : 'Verify & Initialize Cloud Shop'}</span>
            </button>
          </form>
        )}

        {/* Footer WhatsApp Help & Public Storefront Link */}
        <div className="pt-3 border-t border-zinc-800/80 space-y-2.5 text-center">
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

          {onOpenWebsite && (
            <button
              type="button"
              onClick={onOpenWebsite}
              className="inline-flex items-center gap-1.5 text-[11px] text-[#DFCA95] hover:underline cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Visit Public Boutique Online Showroom</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
