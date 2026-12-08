import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck, KeyRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AuthUser } from '../../types.ts';
import { apiRequest, setApiToken } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { FG_EASE, RippleButton, SpotlightCard } from '../ui/MotionPrimitives.tsx';

interface AuthPagesProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register' | 'home') => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPages({ mode, onSwitchMode, onAuthenticated }: AuthPagesProps) {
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

  // Member registration state
  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
  });

  // Forgot / Reset state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNote, setForgotNote] = useState('');
  const [resetForm, setResetForm] = useState({ token: '', newPassword: '' });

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

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(regForm),
      });
      setApiToken(res.token);
      showSuccess('Member account created. Welcome to Fit Garage.');
      onAuthenticated(res.user);
    } catch (err: any) {
      showError(err.message || 'Registration failed.');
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
    <div className="min-h-screen bg-[#101314] text-[#F2F2EC] flex flex-col justify-center px-6 py-12 relative overflow-hidden">
      {/* Subtle graphite & lime ambient backdrop */}
      <div aria-hidden="true" className="fixed inset-0 pointer-events-none">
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
        <button
          type="button"
          onClick={() => onSwitchMode('home')}
          className="group inline-flex items-center gap-2 text-sm text-[#9DA5A8] hover:text-[#F2F2EC] mb-6 cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          Back to Fit Garage
        </button>

        {/* First-Run Admin Claim Notice */}
        <AnimatePresence>
          {mode === 'login' && needsAdminSetup && !showAdminSetup && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mb-6 p-5 bg-[#191E20] border border-[#C7F36B]/55 rounded-xl flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#C7F36B] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#F2F2EC]">
                    First-Run Administrator Setup Required
                  </h2>
                  <p className="text-xs text-[#9DA5A8] mt-1 leading-relaxed">
                    No Administrator account has been claimed yet. Set up the primary Fit Garage Admin credentials now.
                  </p>
                </div>
              </div>
              <RippleButton
                type="button"
                onClick={() => setShowAdminSetup(true)}
                className="fg-crimson-gradient-hover px-3.5 py-2 text-xs font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Claim Admin
              </RippleButton>
            </motion.div>
          )}
        </AnimatePresence>

        <SpotlightCard className="border border-[#2A3134] rounded-xl p-6 sm:p-8 shadow-2xl shadow-black/50">
          <div
            aria-hidden="true"
            className="h-[2px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#C7F36B]/85 via-[#C7F36B]/40 to-transparent"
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
                    className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  />
                </div>
                <RippleButton
                  type="submit"
                  disabled={busy}
                  className="fg-crimson-gradient-hover w-full py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Creating Admin...' : 'Create Administrator Account'}
                </RippleButton>
              </form>
            </>
          ) : mode === 'login' ? (
            <>
              <div className="mb-6">
                <h1 className="font-display text-3xl font-bold text-white">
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
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-zinc-400">Password</label>
                      <button
                        type="button"
                        onClick={() => setSubView('forgot')}
                        className="text-xs text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    disabled={busy}
                    className="fg-crimson-gradient-hover w-full py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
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
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  {forgotNote && (
                    <div className="p-3.5 rounded-lg bg-[#101314] border border-[#2A3134] text-xs text-[#F2F2EC] leading-relaxed">
                      {forgotNote}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <RippleButton
                      type="submit"
                      disabled={busy}
                      className="fg-crimson-gradient-hover flex-1 py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                    >
                      {busy ? 'Submitting...' : 'Request Reset'}
                    </RippleButton>
                    <button
                      type="button"
                      onClick={() => setSubView('reset')}
                      className="inline-flex items-center gap-1.5 py-2.5 px-4 text-sm font-medium text-[#F2F2EC] bg-[#101314] border border-[#2A3134] rounded-lg hover:border-[#424B4F] cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      Enter Token
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('signin')}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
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
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    disabled={busy}
                    className="fg-crimson-gradient-hover w-full py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                  >
                    {busy ? 'Resetting...' : 'Reset Password'}
                  </RippleButton>
                  <button
                    type="button"
                    onClick={() => setSubView('signin')}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              <div className="mt-6 pt-5 border-t border-[#2A3134] text-sm text-[#9DA5A8] flex items-center justify-between">
                <span>New to Fit Garage?</span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('register')}
                  className="font-semibold text-[#F2F2EC] hover:text-[#C7F36B] cursor-pointer"
                >
                  Register as Member
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="font-display text-3xl font-bold text-white">Member Registration</h1>
                <p className="text-sm text-zinc-400 mt-1">
                  Create your personal Fit Garage account to activate plans and track workouts.
                </p>
              </div>

              <form onSubmit={handleRegister} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={regForm.fullName}
                      onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                      placeholder="Rohan Verma"
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={regForm.email}
                      onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                      placeholder="rohan@example.com"
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Password (min 8 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={regForm.password}
                      onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      placeholder="+91 98450 11223"
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={regForm.dateOfBirth}
                      onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Gender
                    </label>
                    <select
                      value={regForm.gender}
                      onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Non-binary">Non-binary</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={regForm.address}
                    onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                    placeholder="Indiranagar, Bengaluru"
                    className="w-full px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  />
                </div>

                <RippleButton
                  type="submit"
                  disabled={busy}
                  className="fg-crimson-gradient-hover w-full py-2.5 px-4 text-sm font-bold uppercase tracking-wide rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Creating Account...' : 'Create Member Account'}
                </RippleButton>
              </form>

              <div className="mt-6 pt-5 border-t border-[#2A3134] text-sm text-[#9DA5A8] flex items-center justify-between">
                <span>Already a member?</span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('login')}
                  className="font-semibold text-[#F2F2EC] hover:text-[#C7F36B] cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </>
          )}
        </SpotlightCard>
      </motion.div>
    </div>
  );
}
