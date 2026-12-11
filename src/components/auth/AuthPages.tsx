import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck, KeyRound, CheckCircle2, AlertCircle, Mail } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AuthUser } from '../../types.ts';
import { apiRequest, setApiToken } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { FG_EASE, RippleButton, SpotlightCard } from '../ui/MotionPrimitives.tsx';
import { GymLogo } from '../ui/GymLogo.tsx';

interface AuthPagesProps {
  mode: 'login' | 'register';
  initialInviteCode?: string;
  onSwitchMode: (mode: 'login' | 'register' | 'home') => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPages({ mode, initialInviteCode, onSwitchMode, onAuthenticated }: AuthPagesProps) {
  const { showSuccess, showError } = useToast();

  // Admin setup status
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [showAdminSetup, setShowAdminSetup] = useState(false);
  const [subView, setSubView] = useState<'signin' | 'forgot' | 'reset'>('signin');

  // Sign in state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin first-run setup state
  const [adminSetup, setAdminSetup] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  // Member account activation state
  const [activationStep, setActivationStep] = useState<'verify' | 'password'>('verify');
  const [inviteCodeInput, setInviteCodeInput] = useState(initialInviteCode || '');
  const [contactInput, setContactInput] = useState('');
  const [activationError, setActivationError] = useState('');
  const [verifiedMember, setVerifiedMember] = useState<{
    fullName: string;
    memberCode: string;
    inviteCode: string;
    email: string;
    maskedEmail: string;
    requiresEmailOtp: boolean;
  } | null>(null);
  const [activationOtp, setActivationOtp] = useState('');
  const [activationPass, setActivationPass] = useState({ password: '', confirmPassword: '' });

  // Forgot / Reset state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [resetForm, setResetForm] = useState({ token: '', newPassword: '' });

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCodeInput(initialInviteCode);
      setActivationStep('verify');
      setVerifiedMember(null);
      setActivationError('');
    }
  }, [initialInviteCode]);

  useEffect(() => {
    apiRequest<{ needsAdminSetup: boolean }>('/api/auth/admin-setup-status')
      .then((res) => {
        setNeedsAdminSetup(res.needsAdminSetup);
      })
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      setApiToken(res.token);
      showSuccess(`Welcome back, ${res.user.fullName}.`);
      onAuthenticated(res.user);
    } catch (err: any) {
      showError(err.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    if (adminSetup.password !== adminSetup.confirmPassword) {
      showError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName: adminSetup.fullName,
          email: adminSetup.email,
          password: adminSetup.password,
        }),
      });
      setApiToken(res.token);
      setNeedsAdminSetup(false);
      showSuccess('Initial Administrator account created.');
      onAuthenticated(res.user);
    } catch (err: any) {
      showError(err.message || 'Admin setup failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyInvite(e: React.FormEvent) {
    e.preventDefault();
    setActivationError('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        valid: boolean;
        fullName: string;
        memberCode: string;
        inviteCode: string;
        email: string;
        maskedEmail: string;
        requiresEmailOtp: boolean;
      }>('/api/auth/verify-invite', {
        method: 'POST',
        body: JSON.stringify({
          code: inviteCodeInput.trim(),
          contact: contactInput.trim(),
        }),
      });
      setVerifiedMember({
        fullName: res.fullName,
        memberCode: res.memberCode,
        inviteCode: res.inviteCode,
        email: res.email,
        maskedEmail: res.maskedEmail || res.email,
        requiresEmailOtp: Boolean(res.requiresEmailOtp),
      });
      setActivationOtp('');
      setActivationStep('password');
      showSuccess(
        res.requiresEmailOtp
          ? `6-digit verification code sent to ${res.maskedEmail || res.email}.`
          : `Record verified for ${res.fullName}. Set your password to finish.`
      );
    } catch (err: any) {
      const msg =
        err.message ||
        'Unable to verify invite details. Please contact Fit Garage front desk staff.';
      setActivationError(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleResendActivationOtp() {
    setActivationError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/resend-activation-otp', {
        method: 'POST',
        body: JSON.stringify({
          code: verifiedMember?.inviteCode || inviteCodeInput.trim(),
          contact: contactInput.trim(),
        }),
      });
      showSuccess(res.message);
    } catch (err: any) {
      const msg = err.message || 'Unable to resend verification code.';
      setActivationError(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateAccount(e: React.FormEvent) {
    e.preventDefault();
    setActivationError('');
    if (verifiedMember?.requiresEmailOtp && !/^\d{6}$/.test(activationOtp.trim())) {
      setActivationError('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    if (activationPass.password.length < 8) {
      setActivationError('Password must be at least 8 characters long.');
      return;
    }
    if (activationPass.password !== activationPass.confirmPassword) {
      setActivationError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; email: string }>(
        '/api/auth/activate-account',
        {
          method: 'POST',
          body: JSON.stringify({
            code: verifiedMember?.inviteCode || inviteCodeInput.trim(),
            contact: contactInput.trim(),
            otp: verifiedMember?.requiresEmailOtp ? activationOtp.trim() : undefined,
            password: activationPass.password,
            confirmPassword: activationPass.confirmPassword,
          }),
        }
      );
      showSuccess(res.message);
      setLoginEmail(res.email || verifiedMember?.email || '');
      setLoginPassword('');
      setActivationOtp('');
      setActivationPass({ password: '', confirmPassword: '' });
      setVerifiedMember(null);
      setActivationStep('verify');
      setInviteCodeInput('');
      setContactInput('');
      setSubView('signin');
      onSwitchMode('login');
    } catch (err: any) {
      const msg =
        err.message ||
        'Unable to activate your account. Please contact Fit Garage front desk staff.';
      setActivationError(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setForgotNote(res.message);
    } catch (err: any) {
      showError(err.message || 'Request failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(resetForm),
      });
      showSuccess(res.message);
      setSubView('signin');
    } catch (err: any) {
      showError(err.message || 'Reset failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090909] text-[#F5F5F5] flex flex-col justify-center px-4 sm:px-6 py-6 sm:py-12 relative overflow-x-clip">
      {/* Subtle obsidian & crimson ambient backdrop */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="fg-ambient-orb-primary absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full blur-3xl" />
        <div className="fg-ambient-orb-ember absolute -bottom-32 right-1/4 w-[460px] h-[460px] rounded-full blur-3xl" />
        <div className="fg-mesh-grid absolute inset-0" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: FG_EASE }}
        className="max-w-lg w-full mx-auto relative z-10"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6">
          <button
            type="button"
            onClick={() => onSwitchMode('home')}
            className="group inline-flex items-center gap-2 min-h-[44px] text-sm text-[#A1A1AA] hover:text-[#F5F5F5] cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            Back to Fit Garage
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('home')}
            className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer hover:opacity-90 transition-opacity"
          >
            <GymLogo size="md" />
            <span className="font-display text-xl font-bold uppercase tracking-wider text-[#F5F5F5]">
              Fit Garage
            </span>
          </button>
        </div>

        {/* First-Run Admin Claim Notice */}
        <AnimatePresence>
          {mode === 'login' && needsAdminSetup && !showAdminSetup && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-5 sm:mb-6 p-4 sm:p-5 bg-[#171719] border border-[#E50914]/55 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-start justify-between gap-3 sm:gap-4"
            >
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#E50914] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#F5F5F5]">
                    First-Run Administrator Setup Required
                  </h2>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                    No Administrator account has been claimed yet. Set up the primary Fit Garage Admin credentials now.
                  </p>
                </div>
              </div>
              <RippleButton
                type="button"
                onClick={() => setShowAdminSetup(true)}
                className="fg-crimson-gradient-hover w-full sm:w-auto min-h-[44px] px-3.5 py-2.5 text-xs font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center"
              >
                Claim Admin
              </RippleButton>
            </motion.div>
          )}
        </AnimatePresence>

        <SpotlightCard className="border border-[#292929] rounded-xl p-5 sm:p-8 shadow-2xl shadow-black/50">
          <div
            aria-hidden="true"
            className="h-[2px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#E50914]/85 via-[#E50914]/40 to-transparent"
          />
          {mode === 'login' && showAdminSetup && needsAdminSetup ? (
            <>
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h1 className="font-display text-3xl font-bold text-white">
                    Initial Admin Setup
                  </h1>
                  <p className="text-sm text-zinc-400 mt-1">
                    Create the primary Fit Garage Administrator account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminSetup(false)}
                  className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                >
                  Back to Login
                </button>
              </div>

              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Administrator Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={adminSetup.fullName}
                    onChange={(e) => setAdminSetup({ ...adminSetup, fullName: e.target.value })}
                    placeholder="Gym Director"
                    className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Admin Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={adminSetup.email}
                    onChange={(e) => setAdminSetup({ ...adminSetup, email: e.target.value })}
                    placeholder="admin@fitgarage.club"
                    className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Password (min 8 chars) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminSetup.password}
                    onChange={(e) => setAdminSetup({ ...adminSetup, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Confirm Password *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminSetup.confirmPassword}
                    onChange={(e) =>
                      setAdminSetup({ ...adminSetup, confirmPassword: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
                <RippleButton
                  type="submit"
                  disabled={busy}
                  className="fg-crimson-gradient-hover w-full min-h-[44px] py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Creating Admin...' : 'Create Administrator Account'}
                </RippleButton>
              </form>
            </>
          ) : mode === 'login' ? (
            <>
              <div className="mb-5 sm:mb-6">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {subView === 'signin'
                    ? 'Sign In to Fit Garage'
                    : subView === 'forgot'
                    ? 'Recover Account Access'
                    : 'Reset Your Password'}
                </h1>
                <p className="text-sm text-zinc-400 mt-1">
                  {subView === 'signin'
                    ? 'Access your Member portal or Admin management console.'
                    : subView === 'forgot'
                    ? 'Submit a password reset request for your registered email.'
                    : 'Enter the one-time reset token issued by your Fit Garage Admin.'}
                </p>
              </div>

              {subView === 'signin' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-zinc-400">Password</label>
                      <button
                        type="button"
                        onClick={() => setSubView('forgot')}
                        className="text-xs text-[#E50914] hover:text-[#FF252F] py-1 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    disabled={busy}
                    className="fg-crimson-gradient-hover w-full min-h-[44px] py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Signing in...' : 'Sign In'}
                  </RippleButton>
                </form>
              )}

              {subView === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Registered Email
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="member@example.com"
                      className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  {forgotNote && (
                    <div className="p-3.5 rounded-lg bg-[#090909] border border-[#292929] text-xs text-[#F5F5F5] leading-relaxed">
                      {forgotNote}
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                    <RippleButton
                      type="submit"
                      disabled={busy}
                      className="fg-crimson-gradient-hover flex-1 min-h-[44px] py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                    >
                      {busy ? 'Submitting...' : 'Request Reset'}
                    </RippleButton>
                    <button
                      type="button"
                      onClick={() => setSubView('reset')}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 px-4 text-sm font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      Enter Token
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('signin')}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer py-1"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              {subView === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      One-Time Reset Token
                    </label>
                    <input
                      type="text"
                      required
                      value={resetForm.token}
                      onChange={(e) => setResetForm({ ...resetForm, token: e.target.value })}
                      placeholder="Paste reset token"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      New Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={resetForm.newPassword}
                      onChange={(e) => setResetForm({ ...resetForm, newPassword: e.target.value })}
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    disabled={busy}
                    className="fg-crimson-gradient-hover w-full min-h-[44px] py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                  >
                    {busy ? 'Resetting...' : 'Reset Password'}
                  </RippleButton>
                  <button
                    type="button"
                    onClick={() => setSubView('signin')}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer py-1"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              <div className="mt-6 pt-5 border-t border-[#292929] text-sm text-[#A1A1AA] flex flex-wrap items-center justify-between gap-2">
                <span>Have a Fit Garage invite code?</span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('register')}
                  className="font-semibold text-[#F5F5F5] hover:text-[#E50914] py-1 cursor-pointer"
                >
                  Activate Account
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mb-5 sm:mb-6">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  Activate Member Account
                </h1>
                <p className="text-sm text-zinc-400 mt-1">
                  {activationStep === 'verify'
                    ? 'Enter your Fit Garage invite code (or Member ID) and registered email or phone number to verify your membership record.'
                    : 'Create your password to complete activation and access your member portal.'}
                </p>
              </div>

              {activationError && (
                <div className="mb-5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5 leading-relaxed">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{activationError}</span>
                </div>
              )}

              {activationStep === 'verify' ? (
                <form onSubmit={handleVerifyInvite} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Invite Code or Member ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={inviteCodeInput}
                      onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                      placeholder="FG-7X9K2P"
                      className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono tracking-wider text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Registered Email or Phone Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={contactInput}
                      onChange={(e) => setContactInput(e.target.value)}
                      placeholder="you@example.com or +91 98450 11223"
                      className="w-full px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    disabled={busy}
                    className="fg-crimson-gradient-hover w-full min-h-[44px] py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Verifying Record...' : 'Verify Member Record'}
                  </RippleButton>
                </form>
              ) : (
                <form onSubmit={handleActivateAccount} className="space-y-4">
                  {verifiedMember && (
                    <div className="p-3.5 bg-[#090909] border border-[#E50914]/40 rounded-lg flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-[#E50914] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#F5F5F5] truncate">
                            {verifiedMember.fullName}
                          </div>
                          <div className="text-[11px] font-mono text-[#A1A1AA] break-all">
                            {verifiedMember.memberCode} · {verifiedMember.maskedEmail}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActivationStep('verify');
                          setActivationError('');
                          setActivationOtp('');
                        }}
                        className="text-xs text-[#E50914] hover:underline cursor-pointer shrink-0 py-1 px-1"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  {verifiedMember?.requiresEmailOtp && (
                    <div className="p-3.5 bg-[#090909] border border-[#292929] rounded-lg space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F5F5]">
                          <Mail className="w-3.5 h-3.5 text-[#E50914]" />
                          Email Verification Code *
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleResendActivationOtp}
                          className="text-xs text-[#E50914] hover:underline cursor-pointer disabled:opacity-50 py-1"
                        >
                          Resend Code
                        </button>
                      </div>
                      <p className="text-[11px] text-[#A1A1AA]">
                        Enter the 6-digit code sent to <span className="font-mono text-[#F5F5F5] break-all">{verifiedMember.maskedEmail}</span> to confirm ownership of your email.
                      </p>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={activationOtp}
                        onChange={(e) => setActivationOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit code"
                        className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#171719] border border-[#292929] rounded-lg text-center font-mono text-base tracking-[0.4em] text-[#E50914] focus:outline-none focus:border-[#E50914]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Password (minimum 8 characters) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={activationPass.password}
                      onChange={(e) =>
                        setActivationPass({ ...activationPass, password: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={activationPass.confirmPassword}
                      onChange={(e) =>
                        setActivationPass({ ...activationPass, confirmPassword: e.target.value })
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    disabled={busy}
                    className="fg-crimson-gradient-hover w-full min-h-[44px] py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Activating Account...' : 'Activate Member Account'}
                  </RippleButton>
                </form>
              )}

              <div className="mt-6 pt-5 border-t border-[#292929] space-y-3">
                <div className="text-sm text-[#A1A1AA] flex flex-wrap items-center justify-between gap-2">
                  <span>Already activated?</span>
                  <button
                    type="button"
                    onClick={() => onSwitchMode('login')}
                    className="font-semibold text-[#F5F5F5] hover:text-[#E50914] py-1 cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                  Not a member yet? Visit Fit Garage or contact us to get your invite code.
                </p>
              </div>
            </>
          )}
        </SpotlightCard>
      </motion.div>
    </div>
  );
}
