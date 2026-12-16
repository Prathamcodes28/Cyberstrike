import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Recycle,
  ShieldCheck,
  Truck,
  UserPlus,
} from 'lucide-react';
import type { AppRole } from '../types/ewaste';
import {
  isSupabaseConfigured,
  resendVerificationEmail,
  signInUnified,
  signInWithGoogleOAuth,
  signUpUnified,
  type UnifiedAuthUser,
} from '../services/supabaseClient';

const REGISTER_ACCOUNT_TYPES: {
  role: Extract<AppRole, 'seller' | 'buyer'>;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: 'seller',
    title: 'Sell E-Waste',
    subtitle: 'Get instant estimates & schedule doorstep pickup',
    icon: Truck,
  },
  {
    role: 'buyer',
    title: 'Buy as a Recycler',
    subtitle: 'Bid on verified 20+ unit bulk e-waste lots',
    icon: Building2,
  },
];

const LOGIN_ROLE_OPTIONS: { role: AppRole; label: string }[] = [
  { role: 'seller', label: 'Seller' },
  { role: 'buyer', label: 'Recycler Buyer' },
  { role: 'admin', label: 'Operations' },
];

export function AuthPortal({
  initialTab = 'login',
  onAuthenticated,
  onClose,
}: {
  initialTab?: 'login' | 'register';
  onAuthenticated: (user: UnifiedAuthUser, message: string) => void;
  onClose?: () => void;
}) {
  const [page, setPage] = useState<'login' | 'register'>(initialTab);
  const [role, setRole] = useState<AppRole>('seller');
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [city, setCity] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localAccounts, setLocalAccounts] = useState<Record<string, UnifiedAuthUser>>({});
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [needsConfirmationEmail, setNeedsConfirmationEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const registerRole: 'seller' | 'buyer' = role === 'buyer' ? 'buyer' : 'seller';

  const switchTab = (nextPage: 'login' | 'register') => {
    setPage(nextPage);
    setErrorMsg(null);
    setSuccessMsg(null);
    setNeedsConfirmationEmail(null);
    if (nextPage === 'register' && role === 'admin') {
      setRole('seller');
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setNeedsConfirmationEmail(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogleOAuth();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start Google sign-in.'
      );
      setGoogleBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!needsConfirmationEmail) return;
    setResendingEmail(true);
    setErrorMsg(null);
    try {
      await resendVerificationEmail(needsConfirmationEmail);
      setSuccessMsg(
        `Verification email resent to ${needsConfirmationEmail}. Check your inbox and spam folder.`
      );
      setNeedsConfirmationEmail(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not resend verification email.'
      );
    } finally {
      setResendingEmail(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setNeedsConfirmationEmail(null);
    setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const cached = localAccounts[normalizedEmail];
      const res = await signInUnified({
        email: normalizedEmail,
        password,
        fallbackRole: cached?.role ?? role,
      });
      const resolvedUser: UnifiedAuthUser =
        res.source === 'local' && cached
          ? { ...cached, id: res.user.id }
          : res.user;
      const roleLabel =
        resolvedUser.role === 'buyer'
          ? 'Recycler Buyer'
          : resolvedUser.role === 'admin'
          ? 'Operations'
          : 'Seller';
      onAuthenticated(
        resolvedUser,
        `Welcome back, ${resolvedUser.name} (${roleLabel})`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.';
      if (/confirm/i.test(msg) && email.trim()) {
        setNeedsConfirmationEmail(email.trim().toLowerCase());
      }
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const accountRole = registerRole;
      const res = await signUpUnified({
        name: name.trim() || 'EcoTrace Partner',
        email: normalizedEmail,
        password,
        organization:
          organization.trim() ||
          (accountRole === 'seller' ? 'Independent Seller' : 'Recycling Partner'),
        city: city.trim() || 'Mumbai, MH',
        role: accountRole,
        license_number:
          accountRole === 'buyer'
            ? licenseNumber.trim() || 'PENDING-VERIFICATION'
            : undefined,
      });
      setLocalAccounts((prev) => ({ ...prev, [normalizedEmail]: res.user }));
      if (res.requiresEmailVerification) {
        setSuccessMsg(
          res.note ||
            'Account created! Please confirm your email from your inbox, then sign in.'
        );
        setPassword('');
        setPage('login');
        return;
      }
      setSuccessMsg(res.note || 'Your EcoTrace account is ready. Signing you in...');
      onAuthenticated(
        res.user,
        `Welcome to EcoTrace, ${res.user.name}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not create your account. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-xl space-y-4">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to EcoTrace
          </button>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {/* Header */}
          <div className="bg-[#0F172A] text-white px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
                <Recycle className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight">
                  {page === 'login' ? 'Sign in to EcoTrace' : 'Join EcoTrace'}
                </h1>
                <p className="text-[11px] text-slate-400">
                  Certified e-waste pickup, valuation &amp; recycling exchange
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2.5 py-1 rounded-full bg-slate-800 text-emerald-400 border border-slate-700 shrink-0">
              <ShieldCheck className="h-3 w-3" />
              CPCB Verified
            </span>
          </div>

          <div className="p-6 space-y-5">
            {/* Sign In / Create Account Switcher */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                  page === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('register')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                  page === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Create Account
              </button>
            </div>

            {!isSupabaseConfigured && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Local Demo Mode:</strong> <code>VITE_SUPABASE_URL</code> /{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code> are not configured in this build. Accounts
                  created here stay in browser memory only and will not appear in Supabase.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {needsConfirmationEmail && (
                  <button
                    type="button"
                    disabled={resendingEmail}
                    onClick={handleResendConfirmation}
                    className="ml-6 text-xs font-semibold text-red-900 underline hover:text-red-700 disabled:opacity-50"
                  >
                    {resendingEmail ? 'Resending verification email...' : 'Resend verification email'}
                  </button>
                )}
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {isSupabaseConfigured && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleBusy || busy}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2.5"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>
                    {googleBusy ? 'Redirecting to Google...' : 'Continue with Google'}
                  </span>
                </button>

                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="mx-3 text-[11px] font-medium text-slate-400">
                    or continue with email
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>
              </div>
            )}

            {page === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.in"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!isSupabaseConfigured && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Sign in as
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {LOGIN_ROLE_OPTIONS.map((option) => {
                        const selected = role === option.role;
                        return (
                          <button
                            key={option.role}
                            type="button"
                            onClick={() => setRole(option.role)}
                            className={`py-2 px-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                              selected
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                >
                  {busy ? 'Signing in...' : 'Sign In'}
                </button>

                <p className="text-center text-xs text-slate-500">
                  New to EcoTrace?{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('register')}
                    className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    Create an account
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    How will you use EcoTrace?
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {REGISTER_ACCOUNT_TYPES.map((option) => {
                      const Icon = option.icon;
                      const selected = registerRole === option.role;
                      return (
                        <button
                          key={option.role}
                          type="button"
                          onClick={() => setRole(option.role)}
                          className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                            selected
                              ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <Icon
                              className={`h-4 w-4 ${
                                selected ? 'text-emerald-600' : 'text-slate-500'
                              }`}
                            />
                            {selected && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-xs font-bold text-slate-900">{option.title}</div>
                          <div className="text-[11px] leading-snug text-slate-500">
                            {option.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Mehta"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      City / Location
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Mumbai, MH"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {registerRole === 'buyer'
                      ? 'Recycling Facility / Company Name'
                      : 'Company or Organization Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={
                      registerRole === 'buyer'
                        ? 'GreenCycle Recovery Pvt. Ltd.'
                        : 'BKC FinTech Campus (or Individual)'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>

                {registerRole === 'buyer' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      CPCB / SPCB Authorization License
                    </label>
                    <input
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="CPCB/EW-R/2026/MH-0142"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Required before bidding on bulk lots. You can also submit this later during verification.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.in"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
                >
                  {busy ? 'Creating Account...' : 'Create Account'}
                </button>

                <p className="text-center text-xs text-slate-500">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Encrypted authentication · Verified CPCB chain-of-custody</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0 ${
                  isSupabaseConfigured
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {isSupabaseConfigured ? 'Supabase Live' : 'Local Demo Auth'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
