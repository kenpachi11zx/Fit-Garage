import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  CreditCard,
  Dumbbell,
  Receipt,
  User,
  LogOut,
  ExternalLink,
  Menu,
  X,
  Upload,
  CheckCircle2,
  CalendarCheck,
  Copy,
  Check,
  QrCode,
  Smartphone,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { AuthUser, MembershipPlan, PaymentRecord, WorkoutPlan } from '../../types.ts';
import {
  apiRequest,
  formatCurrency,
  formatDateTime,
  formatShortDate,
  readFileAsDataUrl,
} from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ReceiptModal } from '../ui/ReceiptModal.tsx';
import {
  AnimatedNumber,
  FG_EASE,
  RippleButton,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../ui/MotionPrimitives.tsx';

type MemberTab = 'overview' | 'membership' | 'workouts' | 'payments' | 'profile';

interface MemberDashboardProps {
  user: AuthUser;
  currency: string;
  onLogout: () => void;
  onOpenPublicSite: () => void;
  onUserUpdated: (name: string) => void;
}

const NAV_ITEMS: Array<{ id: MemberTab; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'membership', label: 'My Membership', icon: CreditCard },
  { id: 'workouts', label: 'My Workouts', icon: Dumbbell },
  { id: 'payments', label: 'My Payments', icon: Receipt },
  { id: 'profile', label: 'My Profile', icon: User },
];

export function MemberDashboard({
  user,
  currency,
  onLogout,
  onOpenPublicSite,
  onUserUpdated,
}: MemberDashboardProps) {
  const { showSuccess, showError } = useToast();
  const prefersReduced = useReducedMotion();
  const [tab, setTab] = useState<MemberTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [receiptPaymentId, setReceiptPaymentId] = useState<number | null>(null);

  const [dash, setDash] = useState<any>(null);
  const [membershipData, setMembershipData] = useState<{
    currentSubscription: any;
    history: any[];
    availablePlans: MembershipPlan[];
  } | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Profile & password forms
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    dateOfBirth: '',
    gender: 'Prefer not to say',
    address: '',
    emergencyContact: '',
    photoUrl: '',
  });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);

  // Server-verified renewal modal state
  const [renewPlan, setRenewPlan] = useState<MembershipPlan | null>(null);
  const [renewMethod, setRenewMethod] = useState<'UPI' | 'Online'>('UPI');
  const [pendingOrder, setPendingOrder] = useState<{
    paymentId: number;
    transactionRef: string;
    verificationToken: string;
    amount: number;
    method: string;
    upiId: string;
    upiPayeeName: string;
    upiUri: string;
    qrDataUrl: string;
  } | null>(null);
  const [gatewayRef, setGatewayRef] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, mRes, wRes, pRes, aRes] = await Promise.all([
        apiRequest<any>('/api/member/dashboard'),
        apiRequest<any>('/api/member/membership'),
        apiRequest<{ workouts: WorkoutPlan[] }>('/api/member/workouts'),
        apiRequest<{ payments: PaymentRecord[] }>('/api/member/payments'),
        apiRequest<{ records: any[] }>('/api/member/attendance'),
      ]);
      setDash(dRes);
      setMembershipData(mRes);
      setWorkouts(wRes.workouts);
      setPayments(pRes.payments);
      setAttendance(aRes.records);

      if (dRes.profile) {
        setProfileForm({
          fullName: dRes.profile.full_name || '',
          phone: dRes.profile.phone || '',
          dateOfBirth: dRes.profile.date_of_birth || '',
          gender: dRes.profile.gender || 'Prefer not to say',
          address: dRes.profile.address || '',
          emergencyContact: dRes.profile.emergency_contact || '',
          photoUrl: dRes.profile.photo_url || '',
        });
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load member dashboard.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleStartRenewal() {
    if (!renewPlan) return;
    setBusy(true);
    try {
      const order = await apiRequest<{
        paymentId: number;
        transactionRef: string;
        verificationToken: string;
        amount: number;
        method: string;
        upiId: string;
        upiPayeeName: string;
        upiUri: string;
        qrDataUrl: string;
      }>('/api/member/membership/renew', {
        method: 'POST',
        body: JSON.stringify({ planId: renewPlan.id, method: renewMethod }),
      });
      setPendingOrder(order);
      setGatewayRef('');
      setCopiedUpi(false);
    } catch (err: any) {
      showError(err.message || 'Unable to initiate renewal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyUpi(upiId: string) {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopiedUpi(true);
      showSuccess('UPI ID copied to clipboard.');
      setTimeout(() => setCopiedUpi(false), 2500);
    } catch {
      showError('Copy failed. Please select and copy the UPI ID manually.');
    }
  }

  async function handleVerifyRenewal(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingOrder) return;
    setBusy(true);
    const currentPaymentId = pendingOrder.paymentId;
    try {
      const res = await apiRequest<{ paymentId?: number; message: string }>(
        `/api/member/payments/${currentPaymentId}/confirm-gateway`,
        {
          method: 'POST',
          body: JSON.stringify({
            verificationToken: pendingOrder.verificationToken,
            gatewayReference: gatewayRef,
          }),
        }
      );
      showSuccess(res.message);
      setRenewPlan(null);
      setPendingOrder(null);
      await loadAll();
      setReceiptPaymentId(res.paymentId || currentPaymentId);
    } catch (err: any) {
      showError(err.message || 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setProfileForm((f) => ({ ...f, photoUrl: dataUrl }));
    } catch (err: any) {
      showError(err.message || 'Invalid image.');
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/member/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      onUserUpdated(profileForm.fullName);
      showSuccess('Profile updated.');
      loadAll();
    } catch (err: any) {
      showError(err.message || 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      showSuccess('Password changed successfully.');
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err: any) {
      showError(err.message || 'Unable to change password.');
    } finally {
      setBusy(false);
    }
  }

  const groupedWorkouts = useMemo(() => {
    return workouts.map((wp) => {
      const byDay: Record<string, typeof wp.exercises> = {};
      for (const ex of wp.exercises) {
        if (!byDay[ex.day_of_week]) byDay[ex.day_of_week] = [];
        byDay[ex.day_of_week].push(ex);
      }
      return { ...wp, byDay };
    });
  }, [workouts]);

  const activeLabel = NAV_ITEMS.find((i) => i.id === tab)?.label || 'Overview';
  const curSub = dash?.currentSubscription;

  return (
    <div className="min-h-screen bg-[#101314] text-[#F2F2EC] flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-[#151A1C] border-r border-[#2A3134]">
        <div className="h-16 px-6 flex items-center border-b border-[#2A3134]">
          <span className="font-display text-2xl font-bold uppercase tracking-wider text-[#F2F2EC]">
            Fit Garage
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  active ? 'text-[#101314]' : 'text-[#9DA5A8] hover:text-[#F2F2EC] hover:bg-[#191E20]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="member-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 fg-crimson-gradient rounded-lg"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#2A3134] space-y-2">
          <div className="px-3 py-2">
            <div className="text-sm font-medium text-[#F2F2EC] truncate">{user.fullName}</div>
            <div className="text-xs text-[#9DA5A8] font-mono">{user.memberCode}</div>
          </div>
          <button
            type="button"
            onClick={onOpenPublicSite}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#C4CBC9] hover:text-[#F2F2EC] rounded-lg hover:bg-[#191E20] cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" />
            Public Website
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#C4CBC9] hover:text-red-400 rounded-lg hover:bg-[#191E20] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <motion.div
              initial={prefersReduced ? false : { x: -264 }}
              animate={{ x: 0 }}
              exit={{ x: -264 }}
              transition={{ duration: 0.24, ease: FG_EASE }}
              className="w-64 bg-[#151A1C] border-r border-[#2A3134] flex flex-col"
            >
              <div className="h-16 px-5 flex items-center justify-between border-b border-[#2A3134]">
                <span className="font-display text-2xl font-bold uppercase tracking-wider text-[#F2F2EC]">
                  Fit Garage
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="p-2 text-[#9DA5A8] hover:text-[#F2F2EC] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold ${
                        active ? 'fg-crimson-gradient' : 'text-[#9DA5A8] hover:text-[#F2F2EC]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#2A3134] space-y-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </motion.div>
            <div className="flex-1 bg-black/70 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-6 bg-[#101314] border-b border-[#2A3134] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 text-[#C4CBC9] hover:text-[#F2F2EC] rounded-lg hover:bg-[#191E20]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#9DA5A8]">
              <span>Member Portal</span>
              <span className="mx-2">/</span>
              <span className="text-[#F2F2EC] font-semibold">{activeLabel}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPublicSite}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#D6DCD9] bg-[#191E20] border border-[#2A3134] rounded-lg hover:text-[#F2F2EC] cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Public Website
          </button>
        </header>

        <main className="flex-1 p-6 max-w-[1280px] w-full mx-auto">
          {loading ? (
            <div className="text-sm text-[#9DA5A8] py-12">Loading your portal...</div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18, ease: FG_EASE }}
              >
                {/* OVERVIEW TAB */}
                {tab === 'overview' && dash && (
                  <div className="space-y-6">
                    <div className="relative overflow-hidden p-6 bg-[#191E20] border border-[#2A3134] rounded-xl flex flex-wrap items-center justify-between gap-4">
                      <div
                        aria-hidden="true"
                        className="h-[2px] absolute inset-x-0 top-0 bg-gradient-to-r from-[#C7F36B]/85 via-[#C7F36B]/40 to-transparent"
                      />
                      <div>
                        <h1 className="font-display text-3xl font-bold uppercase text-[#F2F2EC]">
                          Welcome back, <span className="text-[#C7F36B]">{dash.profile.full_name}</span>
                        </h1>
                        <p className="text-sm text-[#9DA5A8] mt-1">
                          Member ID <span className="font-mono text-[#F2F2EC]">{dash.profile.member_code}</span> · Account Status:{' '}
                          <span className="text-[#F2F2EC] font-medium">{dash.profile.status}</span>
                        </p>
                      </div>
                      {(!curSub || curSub.status !== 'Active') && (
                        <RippleButton
                          type="button"
                          onClick={() => setTab('membership')}
                          className="fg-crimson-gradient-hover px-4 py-2 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                        >
                          Activate Membership
                        </RippleButton>
                      )}
                    </div>

                    {/* Summary Cards */}
                    <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" stagger={0.05}>
                      <StaggerItem>
                        <SpotlightCard className="p-5 border border-zinc-800 rounded-xl h-full">
                          <div className="text-xs text-zinc-400">Membership Status</div>
                          <div
                            className={`font-display text-2xl font-bold mt-2 ${
                              curSub?.status === 'Active'
                                ? 'text-emerald-400'
                                : curSub?.status === 'Expired'
                                ? 'text-red-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {curSub ? curSub.status : 'No Active Plan'}
                          </div>
                          <div className="text-xs text-zinc-400 mt-1">
                            {curSub?.plan_name || 'Choose a plan in My Membership'}
                          </div>
                        </SpotlightCard>
                      </StaggerItem>

                      <StaggerItem>
                        <SpotlightCard className="p-5 border border-zinc-800 rounded-xl h-full">
                          <div className="text-xs text-zinc-400">Expiry Date</div>
                          <div className="font-mono text-2xl font-bold text-white mt-2 tabular-nums">
                            {curSub ? formatShortDate(curSub.expiry_date) : '—'}
                          </div>
                          <div className="text-xs text-zinc-400 mt-1 tabular-nums">
                            {curSub ? (
                              <>
                                <AnimatedNumber value={Number(curSub.daysRemaining) || 0} /> days
                                remaining
                              </>
                            ) : (
                              'No active cycle'
                            )}
                          </div>
                        </SpotlightCard>
                      </StaggerItem>

                      <StaggerItem>
                        <SpotlightCard className="p-5 border border-zinc-800 rounded-xl h-full">
                          <div className="text-xs text-zinc-400">Personal Trainer</div>
                          <div className="font-display text-2xl font-bold text-white mt-2">
                            {dash.assignedTrainer ? dash.assignedTrainer.full_name : 'No PT'}
                          </div>
                          {dash.assignedTrainer ? (
                            <div className="text-xs text-zinc-400 mt-1">
                              {dash.assignedTrainer.specialization}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setTab('membership')}
                              className="text-xs text-[#C7F36B] hover:underline mt-1 cursor-pointer"
                            >
                              Gym Area Access · Explore PT Plans
                            </button>
                          )}
                        </SpotlightCard>
                      </StaggerItem>

                      <StaggerItem>
                        <SpotlightCard className="p-5 border border-zinc-800 rounded-xl h-full">
                          <div className="text-xs text-zinc-400">Active Workout Routine</div>
                          <div className="font-display text-xl font-bold text-white mt-2 truncate">
                            {dash.activeWorkout ? dash.activeWorkout.title : 'Not Assigned'}
                          </div>
                          <button
                            type="button"
                            onClick={() => setTab('workouts')}
                            className="text-xs text-[#C7F36B] hover:underline mt-1 cursor-pointer"
                          >
                            View Weekly Split
                          </button>
                        </SpotlightCard>
                      </StaggerItem>
                    </StaggerGrid>

                  {/* Recent Attendance & Recent Payments */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
                        <h2 className="font-display text-xl font-bold text-white">
                          Recent Attendance
                        </h2>
                        <CalendarCheck className="w-4 h-4 text-zinc-400" />
                      </div>
                      <div className="divide-y divide-zinc-800/70">
                        {dash.recentAttendance.length === 0 ? (
                          <p className="p-6 text-sm text-zinc-400">
                            No check-ins recorded yet. Check in at reception when you arrive.
                          </p>
                        ) : (
                          dash.recentAttendance.map((a: any, idx: number) => (
                            <motion.div
                              key={a.id}
                              initial={prefersReduced ? false : { opacity: 0.01, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: 0.22,
                                delay: Math.min(idx * 0.035, 0.24),
                                ease: FG_EASE,
                              }}
                              className="px-6 py-3.5 flex items-center justify-between text-sm hover:bg-zinc-900/40 transition-colors"
                            >
                              <div>
                                <div className="font-mono text-white tabular-nums">
                                  {formatShortDate(a.attendance_date)}
                                </div>
                                <div className="text-xs text-zinc-400">{a.notes || 'Gym session'}</div>
                              </div>
                              <div className="text-right font-mono text-xs text-zinc-300 tabular-nums">
                                <div>In: {formatDateTime(a.check_in_at)}</div>
                                <div>
                                  {a.check_out_at
                                    ? `Out: ${formatDateTime(a.check_out_at)}`
                                    : 'Checked In'}
                                </div>
                              </div>
                            </motion.div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
                        <h2 className="font-display text-xl font-bold text-white">
                          Recent Payments
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab('payments')}
                          className="text-xs text-[#C7F36B] hover:underline cursor-pointer"
                        >
                          All Payments
                        </button>
                      </div>
                      <div className="divide-y divide-zinc-800/70">
                        {dash.recentPayments.length === 0 ? (
                          <p className="p-6 text-sm text-zinc-400">No payments recorded yet.</p>
                        ) : (
                          dash.recentPayments.map((p: PaymentRecord, idx: number) => (
                            <motion.div
                              key={p.id}
                              initial={prefersReduced ? false : { opacity: 0.01, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: 0.22,
                                delay: Math.min(idx * 0.035, 0.24),
                                ease: FG_EASE,
                              }}
                              className="px-6 py-3.5 flex items-center justify-between text-sm hover:bg-zinc-900/40 transition-colors"
                            >
                              <div>
                                <div className="font-medium text-white">
                                  {p.plan_name || 'Gym Payment'}
                                </div>
                                <div className="text-xs text-zinc-400 font-mono">
                                  {p.method} · {p.status} · {formatShortDate(p.paid_at.slice(0, 10))}
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono font-semibold text-white tabular-nums">
                                  {formatCurrency(p.amount, currency)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setReceiptPaymentId(p.id)}
                                  className="text-xs text-[#C7F36B] hover:underline cursor-pointer"
                                >
                                  Receipt
                                </button>
                              </div>
                            </motion.div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* MY MEMBERSHIP TAB */}
              {tab === 'membership' && membershipData && (
                <div className="space-y-8">
                  <div className="p-6 bg-[#191E20] border border-[#2A3134] rounded-xl">
                    <h2 className="font-display text-2xl font-bold text-white mb-4">
                      Current Membership
                    </h2>
                    {membershipData.currentSubscription ? (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-sm">
                        <div>
                          <div className="text-xs text-zinc-400">Plan</div>
                          <div className="text-base font-semibold text-white mt-1">
                            {membershipData.currentSubscription.plan_name}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-zinc-400">Start Date</div>
                          <div className="font-mono text-zinc-200 mt-1 tabular-nums">
                            {formatShortDate(membershipData.currentSubscription.start_date)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-zinc-400">Expiry Date</div>
                          <div className="font-mono text-zinc-200 mt-1 tabular-nums">
                            {formatShortDate(membershipData.currentSubscription.expiry_date)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-zinc-400">Status & Remaining</div>
                          <div className="font-semibold text-white mt-1 tabular-nums">
                            {membershipData.currentSubscription.status} ·{' '}
                            {membershipData.currentSubscription.daysRemaining}d left
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-zinc-400">
                        You do not have an active membership yet. Select a plan below to get started.
                      </p>
                    )}
                  </div>

                  {/* Renew / Upgrade Options */}
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white mb-4">
                      Renew or Upgrade Membership
                    </h2>
                    <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6" stagger={0.05}>
                      {membershipData.availablePlans.map((plan) => (
                        <StaggerItem key={plan.id} className="flex">
                          <SpotlightCard className="w-full p-6 border border-zinc-800 hover:border-zinc-700 rounded-xl flex flex-col justify-between transition-colors">
                            <div>
                              <div className="flex items-baseline justify-between">
                                <h3 className="font-display text-2xl font-bold text-white">
                                  {plan.name}
                                </h3>
                                <span className="font-mono text-xs text-zinc-400">
                                  {plan.duration_days} Days
                                </span>
                              </div>
                              <p className="text-xs text-zinc-400 mt-1">{plan.tagline}</p>
                              <div className="font-mono text-3xl font-bold text-white mt-4 pb-4 border-b border-zinc-800 tabular-nums">
                                {formatCurrency(plan.price, currency)}
                              </div>
                              <ul className="mt-4 space-y-2 text-sm text-zinc-300">
                                {plan.features.map((f) => (
                                  <li key={f} className="flex items-start gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-[#C7F36B] shrink-0 mt-0.5" />
                                    <span>{f}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <RippleButton
                              type="button"
                              onClick={() => {
                                setRenewPlan(plan);
                                setPendingOrder(null);
                              }}
                              className="fg-crimson-gradient-hover mt-6 w-full py-2.5 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                            >
                              Select {plan.name}
                            </RippleButton>
                          </SpotlightCard>
                        </StaggerItem>
                      ))}
                    </StaggerGrid>
                  </div>

                  {/* Membership History */}
                  <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-800">
                      <h2 className="font-display text-xl font-bold text-white">
                        Membership History
                      </h2>
                    </div>
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-zinc-400 border-b border-zinc-800">
                        <tr>
                          <th className="py-3 px-4">Plan</th>
                          <th className="py-3 px-4">Start Date</th>
                          <th className="py-3 px-4">Expiry Date</th>
                          <th className="py-3 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70">
                        {membershipData.history.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-6 px-4 text-center text-zinc-400">
                              No membership history.
                            </td>
                          </tr>
                        ) : (
                          membershipData.history.map((h) => (
                            <tr key={h.id}>
                              <td className="py-3 px-4 font-medium text-white">{h.plan_name}</td>
                              <td className="py-3 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                                {formatShortDate(h.start_date)}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                                {formatShortDate(h.expiry_date)}
                              </td>
                              <td className="py-3 px-4 text-xs font-semibold text-zinc-200">
                                {h.status}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* MY WORKOUTS TAB */}
              {tab === 'workouts' && (
                <div className="space-y-6">
                  {groupedWorkouts.length === 0 ? (
                    <div className="p-8 bg-[#191E20] border border-[#2A3134] rounded-xl text-center text-sm text-zinc-400">
                      No workout plan has been assigned yet. Contact your assigned Fit Garage trainer.
                    </div>
                  ) : (
                    groupedWorkouts.map((wp) => (
                      <div
                        key={wp.id}
                        className="bg-[#191E20] border border-[#2A3134] rounded-xl p-6 space-y-6"
                      >
                        <div className="border-b border-zinc-800 pb-4">
                          <h2 className="font-display text-3xl font-bold text-white">{wp.title}</h2>
                          <p className="text-sm text-zinc-400 mt-1">
                            {wp.goal} · {wp.difficulty} · {wp.duration_weeks} Weeks
                          </p>
                          <p className="text-sm text-zinc-300 mt-3">{wp.description}</p>
                        </div>

                        <div className="space-y-6">
                          {Object.entries(wp.byDay).map(([day, list]) => (
                            <div key={day}>
                              <h3 className="font-display text-xl font-bold text-[#C7F36B] mb-3">
                                {day}
                              </h3>
                              <div className="border border-zinc-800 rounded-lg overflow-hidden">
                                <table className="w-full text-sm text-left">
                                  <thead className="text-xs text-zinc-400 bg-zinc-900/60">
                                    <tr>
                                      <th className="py-2.5 px-4">Exercise</th>
                                      <th className="py-2.5 px-4">Sets × Reps</th>
                                      <th className="py-2.5 px-4">Rest</th>
                                      <th className="py-2.5 px-4">Instructions</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-zinc-800/70">
                                    {list.map((ex, idx) => (
                                      <tr key={idx}>
                                        <td className="py-3 px-4">
                                          <div className="font-medium text-white">
                                            {ex.exercise_name}
                                          </div>
                                          <div className="text-xs text-zinc-400">
                                            {ex.muscle_group} · {ex.equipment}
                                          </div>
                                        </td>
                                        <td className="py-3 px-4 font-mono text-zinc-200 tabular-nums">
                                          {ex.sets} × {ex.reps}
                                        </td>
                                        <td className="py-3 px-4 font-mono text-xs text-zinc-400 tabular-nums">
                                          {ex.rest_seconds}s
                                        </td>
                                        <td className="py-3 px-4 text-xs text-zinc-300 max-w-md">
                                          {ex.instructions}
                                          {ex.notes && (
                                            <div className="text-zinc-400 mt-1">
                                              Coach note: {ex.notes}
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* MY PAYMENTS TAB */}
              {tab === 'payments' && (
                <div className="space-y-6">
                  <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-800">
                      <h2 className="font-display text-2xl font-bold text-white">
                        Payment History & Receipts
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs text-zinc-400 border-b border-zinc-800">
                          <tr>
                            <th className="py-3.5 px-4">Receipt #</th>
                            <th className="py-3.5 px-4">Plan</th>
                            <th className="py-3.5 px-4">Method</th>
                            <th className="py-3.5 px-4">Date</th>
                            <th className="py-3.5 px-4">Status</th>
                            <th className="py-3.5 px-4 text-right">Amount</th>
                            <th className="py-3.5 px-4 text-right">Receipt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                          {payments.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-zinc-400">
                                No payments recorded.
                              </td>
                            </tr>
                          ) : (
                            payments.map((p) => (
                              <tr key={p.id}>
                                <td className="py-3.5 px-4 font-mono text-xs text-white">
                                  {p.receipt_number}
                                </td>
                                <td className="py-3.5 px-4 text-zinc-200">
                                  {p.plan_name || 'Gym Payment'}
                                </td>
                                <td className="py-3.5 px-4 text-zinc-300">{p.method}</td>
                                <td className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums">
                                  {formatDateTime(p.paid_at)}
                                </td>
                                <td className="py-3.5 px-4 text-xs font-semibold text-zinc-200">
                                  {p.status}
                                </td>
                                <td className="py-3.5 px-4 text-right font-mono font-semibold text-white tabular-nums">
                                  {formatCurrency(p.amount, currency)}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setReceiptPaymentId(p.id)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C7F36B] hover:underline cursor-pointer"
                                  >
                                    <Receipt className="w-3.5 h-3.5" />
                                    Download
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Personal Attendance Log */}
                  <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-800">
                      <h2 className="font-display text-xl font-bold text-white">
                        My Attendance History
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="text-xs text-zinc-400 border-b border-zinc-800">
                          <tr>
                            <th className="py-3 px-4">Date</th>
                            <th className="py-3 px-4">Check-In</th>
                            <th className="py-3 px-4">Check-Out</th>
                            <th className="py-3 px-4">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                          {attendance.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-zinc-400">
                                No attendance logs yet.
                              </td>
                            </tr>
                          ) : (
                            attendance.map((a) => (
                              <tr key={a.id}>
                                <td className="py-3 px-4 font-mono text-xs text-white tabular-nums">
                                  {formatShortDate(a.attendance_date)}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                                  {formatDateTime(a.check_in_at)}
                                </td>
                                <td className="py-3 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                                  {a.check_out_at ? formatDateTime(a.check_out_at) : 'Active'}
                                </td>
                                <td className="py-3 px-4 text-xs text-zinc-400">{a.notes || '—'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* MY PROFILE TAB */}
              {tab === 'profile' && dash && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSaveProfile}
                    className="lg:col-span-8 p-6 bg-[#191E20] border border-[#2A3134] rounded-xl space-y-5"
                  >
                    <h2 className="font-display text-2xl font-bold text-white">
                      Personal Profile
                    </h2>

                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-700 overflow-hidden flex items-center justify-center shrink-0">
                        {profileForm.photoUrl ? (
                          <img
                            src={profileForm.photoUrl}
                            alt={profileForm.fullName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-7 h-7 text-zinc-500" />
                        )}
                      </div>
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-zinc-900 border border-zinc-700 rounded-lg hover:bg-zinc-800 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        Upload Profile Photograph
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={profileForm.fullName}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, fullName: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Email (Account ID)
                        </label>
                        <input
                          type="email"
                          disabled
                          value={dash.profile.email}
                          className="w-full px-3 py-2 bg-zinc-900/60 border border-zinc-800 rounded-lg text-sm text-zinc-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={profileForm.phone}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, phone: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Date of Birth
                        </label>
                        <input
                          type="date"
                          value={profileForm.dateOfBirth}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, dateOfBirth: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-400 mb-1">
                          Gender
                        </label>
                        <select
                          value={profileForm.gender}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, gender: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Non-binary">Non-binary</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1">
                        Address
                      </label>
                      <input
                        type="text"
                        value={profileForm.address}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, address: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                      />
                    </div>

                    <div className="flex justify-end">
                      <RippleButton
                        type="submit"
                        disabled={busy}
                        className="fg-crimson-gradient-hover px-5 py-2.5 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer"
                      >
                        Save Profile
                      </RippleButton>
                    </div>
                  </form>

                  <form
                    onSubmit={handleChangePassword}
                    className="lg:col-span-4 p-6 bg-[#191E20] border border-[#2A3134] rounded-xl space-y-4 h-fit"
                  >
                    <h2 className="font-display text-2xl font-bold text-white">Change Password</h2>
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        value={pwForm.currentPassword}
                        onChange={(e) =>
                          setPwForm({ ...pwForm, currentPassword: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-400 mb-1">
                        New Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={pwForm.newPassword}
                        onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                        className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 text-sm font-semibold text-white bg-zinc-800 border border-zinc-700 rounded-lg hover:bg-zinc-700 cursor-pointer"
                    >
                      Update Password
                    </button>
                  </form>
                </div>
              )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Dynamic UPI QR Renewal Modal */}
      <Modal
        open={Boolean(renewPlan)}
        onClose={() => {
          setRenewPlan(null);
          setPendingOrder(null);
          setCopiedUpi(false);
        }}
        title={pendingOrder ? 'Scan & Pay via UPI QR' : `Renew: ${renewPlan?.name}`}
        subtitle={
          pendingOrder
            ? `Order ${pendingOrder.transactionRef} · ${formatCurrency(pendingOrder.amount, currency)}`
            : 'Pay directly via any UPI app and get an instant receipt.'
        }
        maxWidth="md"
      >
        {renewPlan && !pendingOrder && (
          <div className="space-y-5">
            <div className="p-4 bg-[#101314] border border-[#2A3134] rounded-lg flex items-center justify-between">
              <div>
                <div className="font-semibold text-white">{renewPlan.name}</div>
                <div className="text-xs text-zinc-400">{renewPlan.duration_days} Days Validity</div>
              </div>
              <div className="font-mono text-2xl font-bold text-white tabular-nums">
                {formatCurrency(renewPlan.price, currency)}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-2">
                Select Payment Method
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(['UPI', 'Online'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRenewMethod(m)}
                    className={`py-2.5 px-4 text-sm font-medium rounded-lg border cursor-pointer transition-colors ${
                      renewMethod === m
                        ? 'bg-[#C7F36B] border-[#C7F36B] text-[#101314] font-semibold'
                        : 'bg-[#101314] border-[#2A3134] text-[#D6DCD9] hover:border-[#424B4F]'
                    }`}
                  >
                    {m === 'UPI' ? 'UPI QR Code' : 'UPI App / Online'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs text-emerald-300 flex items-start gap-2.5">
              <QrCode className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>
                A dynamic UPI QR code will be generated for the exact amount. Once you submit your UTR, your plan activates and an official receipt opens instantly.
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRenewPlan(null)}
                className="px-4 py-2 text-sm text-zinc-300 bg-zinc-900 border border-zinc-700 rounded-lg cursor-pointer hover:bg-zinc-800"
              >
                Cancel
              </button>
              <RippleButton
                type="button"
                disabled={busy}
                onClick={handleStartRenewal}
                className="fg-crimson-gradient-hover inline-flex items-center gap-2 px-4 py-2 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer disabled:opacity-60"
              >
                <QrCode className="w-4 h-4" />
                {busy ? 'Generating QR...' : 'Generate UPI QR'}
              </RippleButton>
            </div>
          </div>
        )}

        {pendingOrder && (
          <form onSubmit={handleVerifyRenewal} className="space-y-4">
            <div className="p-4 bg-[#101314] border border-[#2A3134] rounded-xl flex flex-col sm:flex-row items-center gap-4">
              {pendingOrder.qrDataUrl && (
                <div className="bg-white p-2.5 rounded-xl shrink-0 shadow-md">
                  <img
                    src={pendingOrder.qrDataUrl}
                    alt="Fit Garage Dynamic UPI QR Code"
                    className="w-40 h-40 object-contain block"
                  />
                </div>
              )}
              <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Pay Exact Amount
                  </div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums">
                    {formatCurrency(pendingOrder.amount, currency)}
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    Payee: <span className="text-zinc-200 font-medium">{pendingOrder.upiPayeeName}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg">
                  <span className="font-mono text-xs text-zinc-200 truncate">
                    {pendingOrder.upiId}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyUpi(pendingOrder.upiId)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded cursor-pointer shrink-0"
                  >
                    {copiedUpi ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy UPI
                      </>
                    )}
                  </button>
                </div>

                {pendingOrder.upiUri.startsWith('upi://pay?') && (
                  <a
                    href={pendingOrder.upiUri}
                    className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-3.5 py-2 text-xs font-semibold text-white bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 rounded-lg transition-colors"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-[#C7F36B]" />
                    Open UPI App (GPay / PhonePe / Paytm)
                  </a>
                )}
              </div>
            </div>

            <div className="px-3.5 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg flex items-center justify-between text-xs text-zinc-400">
              <span>Order Reference</span>
              <span className="font-mono text-zinc-200">{pendingOrder.transactionRef}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                UPI UTR / Transaction Reference ID (6–40 chars) *
              </label>
              <input
                type="text"
                required
                minLength={6}
                maxLength={40}
                pattern="[A-Za-z0-9._\-]{6,40}"
                value={gatewayRef}
                onChange={(e) => setGatewayRef(e.target.value)}
                placeholder="e.g. 432910847512"
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:border-[#C7F36B] focus:outline-none"
              />
              <p className="text-[11px] text-[#9DA5A8] mt-1">
                Enter the 12-digit UTR / UPI Ref No. shown in your payment app after paying.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRenewPlan(null);
                  setPendingOrder(null);
                  setCopiedUpi(false);
                }}
                className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#191E20] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F] hover:text-[#F2F2EC]"
              >
                Pay Later
              </button>
              <RippleButton
                type="submit"
                disabled={busy}
                className="fg-crimson-gradient-hover px-4 py-2 text-sm font-bold uppercase tracking-wide rounded-lg cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Activating...' : 'Confirm & Open Receipt'}
              </RippleButton>
            </div>
          </form>
        )}
      </Modal>

      <ReceiptModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
    </div>
  );
}
