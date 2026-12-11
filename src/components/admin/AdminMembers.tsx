import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, Edit3, Trash2, KeyRound, Copy, RefreshCw, Ban, Check, Mail, MailCheck, AlertCircle, Upload, X, Globe } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { MemberRow, MembershipPlan, TrainerProfile, WorkoutPlan } from '../../types.ts';
import { apiRequest, formatCurrency, formatDateTime, formatShortDate } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { MemberAvatar } from '../ui/MemberAvatar.tsx';
import { FG_EASE, RippleButton } from '../ui/MotionPrimitives.tsx';

interface AdminMembersProps {
  currency: string;
  onOpenReceipt: (paymentId: number) => void;
}

export function AdminMembers({ currency, onOpenReceipt }: AdminMembersProps) {
  const { showSuccess, showError } = useToast();
  const prefersReduced = useReducedMotion();
  const [items, setItems] = useState<MemberRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [subFilter, setSubFilter] = useState('All');
  const [trainerFilter, setTrainerFilter] = useState('All');
  const [sortBy, setSortBy] = useState('created_at');

  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [trainers, setTrainers] = useState<TrainerProfile[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutPlan[]>([]);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState(false);
  const [createdInviteInfo, setCreatedInviteInfo] = useState<{
    memberId: number;
    fullName: string;
    email: string;
    memberCode: string;
    inviteCode: string;
    expiresAt: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editMember, setEditMember] = useState<MemberRow | null>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<MemberRow | null>(null);
  const [photoPreview, setPhotoPreview] = useState<{ name: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetCodeInfo, setResetCodeInfo] = useState<{ token: string; expiresAt: string } | null>(null);

  const [enableOnlineOpen, setEnableOnlineOpen] = useState(false);
  const [enableOnlineEmail, setEnableOnlineEmail] = useState('');
  const [enableOnlineError, setEnableOnlineError] = useState('');
  const [enableOnlineBusy, setEnableOnlineBusy] = useState(false);

  const [createForm, setCreateForm] = useState({
    isOffline: false,
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    planId: '',
    paymentMethod: 'Cash',
  });

  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    emergencyContact: '',
    photoUrl: '',
  });

  const [assignPlanForm, setAssignPlanForm] = useState({
    planId: '',
    paymentMethod: 'Cash',
    paymentStatus: 'Completed',
  });
  const [assignTrainerId, setAssignTrainerId] = useState('');
  const [assignWorkoutId, setAssignWorkoutId] = useState('');

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        status: statusFilter,
        subStatus: subFilter,
        trainerFilter,
        sortBy,
        page: String(page),
        limit: '8',
      });
      const res = await apiRequest<{
        items: MemberRow[];
        total: number;
        totalPages: number;
        emailDeliveryConfigured?: boolean;
      }>(`/api/admin/members?${params.toString()}`);
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setEmailDeliveryConfigured(Boolean(res.emailDeliveryConfigured));
    } catch (err: any) {
      showError(err.message || 'Failed to load members.');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, subFilter, trainerFilter, sortBy, page, showError]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    apiRequest<{ plans: MembershipPlan[] }>('/api/admin/plans')
      .then((r) => setPlans(r.plans))
      .catch(() => {});
    apiRequest<{ trainers: TrainerProfile[] }>('/api/admin/trainers')
      .then((r) => setTrainers(r.trainers))
      .catch(() => {});
    apiRequest<{ plans: WorkoutPlan[] }>('/api/admin/workouts')
      .then((r) => setWorkouts(r.plans))
      .catch(() => {});
  }, []);

  async function openDetail(memberId: number, openUpgrade = false) {
    setResetCodeInfo(null);
    setEnableOnlineError('');
    try {
      const res = await apiRequest<any>(`/api/admin/members/${memberId}`);
      setDetailData(res);
      setEnableOnlineOpen(openUpgrade);
      setEnableOnlineEmail(res.member?.email || '');
      setAssignTrainerId(res.assignedTrainer?.id ? String(res.assignedTrainer.id) : '');
      setAssignWorkoutId(res.assignedWorkouts?.[0]?.id ? String(res.assignedWorkouts[0].id) : '');
    } catch (err: any) {
      showError(err.message || 'Failed to load member details.');
    }
  }

  async function copyToClipboard(text: string, label: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showSuccess(`${label} copied to clipboard.`);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      showError(`Unable to copy ${label.toLowerCase()}. Please copy it manually.`);
    }
  }

  function closeCreateModal() {
    setCreateOpen(false);
    setCreatedInviteInfo(null);
    setCreateError('');
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError('');
    setBusy(true);
    try {
      const res = await apiRequest<{
        id: number;
        memberCode: string;
        accountType: 'online' | 'offline';
        status: string;
        inviteCode?: string | null;
        expiresAt?: string | null;
        inviteEmailSent?: boolean;
        emailDeliveryConfigured?: boolean;
        message?: string;
      }>('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          accountType: createForm.isOffline ? 'offline' : 'online',
          planId: createForm.planId ? Number(createForm.planId) : undefined,
        }),
      });
      if (res.emailDeliveryConfigured !== undefined) {
        setEmailDeliveryConfigured(Boolean(res.emailDeliveryConfigured));
      }

      if (res.accountType === 'offline') {
        showSuccess('Offline member added to roster.');
        setCreateOpen(false);
        setCreatedInviteInfo(null);
      } else {
        showSuccess(
          res.inviteEmailSent
            ? 'Member pre-registered and activation invite emailed.'
            : 'Member pre-registered and invite code generated.'
        );
        setCreatedInviteInfo({
          memberId: res.id,
          fullName: createForm.fullName.trim(),
          email: createForm.email.trim().toLowerCase(),
          memberCode: res.memberCode,
          inviteCode: res.inviteCode || '',
          expiresAt: res.expiresAt || new Date().toISOString(),
        });
      }

      setCreateForm({
        isOffline: false,
        fullName: '',
        email: '',
        phone: '',
        dateOfBirth: '',
        gender: 'Male',
        address: '',
        planId: '',
        paymentMethod: 'Cash',
      });
      loadMembers();
    } catch (err: any) {
      const msg = err.message || 'Failed to add member.';
      setCreateError(msg);
      showError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleEnableOnline(e: React.FormEvent) {
    e.preventDefault();
    if (!detailData?.member?.id) return;
    setEnableOnlineError('');
    setEnableOnlineBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/members/${detailData.member.id}/enable-online`,
        {
          method: 'POST',
          body: JSON.stringify({ email: enableOnlineEmail }),
        }
      );
      showSuccess(res.message);
      setEnableOnlineOpen(false);
      await openDetail(detailData.member.id);
      loadMembers();
    } catch (err: any) {
      const msg = err.message || 'Unable to enable online access.';
      setEnableOnlineError(msg);
      showError(msg);
    } finally {
      setEnableOnlineBusy(false);
    }
  }

  async function handleSendInviteEmail(memberId: number) {
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/members/${memberId}/invite/send-email`,
        { method: 'POST' }
      );
      showSuccess(res.message);
    } catch (err: any) {
      showError(err.message || 'Unable to send invite email.');
    } finally {
      setBusy(false);
    }
  }

  function startEdit(m: MemberRow) {
    setEditMember(m);
    setEditForm({
      fullName: m.full_name,
      email: m.email || '',
      phone: m.phone || '',
      dateOfBirth: m.date_of_birth || '',
      gender: m.gender || 'Prefer not to say',
      address: m.address || '',
      emergencyContact: m.emergency_contact || '',
      photoUrl: m.photo_url || '',
    });
  }

  function handleEditPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showError('Profile photo must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editMember) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/members/${editMember.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      showSuccess('Member updated.');
      setEditMember(null);
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Failed to update member.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(
    memberId: number,
    status: 'Active' | 'Offline' | 'Suspended' | 'Inactive'
  ) {
    try {
      await apiRequest(`/api/admin/members/${memberId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showSuccess(`Member status set to ${status}.`);
      loadMembers();
      if (detailData?.member?.id === memberId) {
        openDetail(memberId);
      }
    } catch (err: any) {
      showError(err.message || 'Unable to change status.');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/members/${deleteTarget.id}`, { method: 'DELETE' });
      showSuccess(`${deleteTarget.full_name} deleted.`);
      setDeleteTarget(null);
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Failed to delete member.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!detailData || !assignPlanForm.planId) return;
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/subscriptions/assign', {
        method: 'POST',
        body: JSON.stringify({
          memberId: detailData.member.id,
          planId: Number(assignPlanForm.planId),
          paymentMethod: assignPlanForm.paymentMethod,
          paymentStatus: assignPlanForm.paymentStatus,
        }),
      });
      showSuccess(res.message);
      openDetail(detailData.member.id);
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Failed to assign membership.');
    }
  }

  async function handleAssignTrainer() {
    if (!detailData) return;
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/trainers/assign', {
        method: 'POST',
        body: JSON.stringify({
          memberId: detailData.member.id,
          trainerId: assignTrainerId ? Number(assignTrainerId) : null,
        }),
      });
      showSuccess(res.message || 'Trainer updated.');
      openDetail(detailData.member.id);
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Failed to update trainer.');
    }
  }

  async function handleAssignWorkout() {
    if (!detailData || !assignWorkoutId) return;
    try {
      await apiRequest('/api/admin/workouts/assign', {
        method: 'POST',
        body: JSON.stringify({
          memberId: detailData.member.id,
          workoutPlanId: Number(assignWorkoutId),
        }),
      });
      showSuccess('Workout plan assigned.');
      openDetail(detailData.member.id);
    } catch (err: any) {
      showError(err.message || 'Failed to assign workout.');
    }
  }

  async function handleGenerateResetToken(memberId: number) {
    try {
      const res = await apiRequest<{ resetToken: string; expiresAt: string }>(
        `/api/admin/members/${memberId}/reset-token`,
        { method: 'POST' }
      );
      setResetCodeInfo({ token: res.resetToken, expiresAt: res.expiresAt });
      showSuccess('One-time password reset token generated.');
    } catch (err: any) {
      showError(err.message || 'Unable to generate reset token.');
    }
  }

  async function handleRegenerateInvite(memberId: number) {
    setBusy(true);
    try {
      const res = await apiRequest<{ inviteCode: string; message: string }>(
        `/api/admin/members/${memberId}/invite/regenerate`,
        { method: 'POST' }
      );
      showSuccess(`New invite code ${res.inviteCode} generated.`);
      await openDetail(memberId);
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Unable to regenerate invite code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeInvite(memberId: number) {
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/members/${memberId}/invite/revoke`,
        { method: 'POST' }
      );
      showSuccess(res.message);
      await openDetail(memberId);
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Unable to revoke invite code.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 flex-1">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1 sm:max-w-sm">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, email, phone..."
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="All">Account: All</option>
              <option value="Active">Account: Active</option>
              <option value="Pending Activation">Account: Pending Activation</option>
              <option value="Offline">Account: Offline</option>
              <option value="Suspended">Account: Suspended</option>
              <option value="Inactive">Account: Inactive</option>
            </select>

            <select
              value={subFilter}
              onChange={(e) => {
                setSubFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="All">Plan: All</option>
              <option value="Active">Plan: Active</option>
              <option value="Expired">Plan: Expired</option>
              <option value="Pending">Plan: Pending</option>
              <option value="None">Plan: None</option>
            </select>

            <select
              value={trainerFilter}
              onChange={(e) => {
                setTrainerFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="All">Trainer: All</option>
              <option value="WithPT">Trainer: With PT</option>
              <option value="NoPT">Trainer: No PT</option>
              {trainers.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  PT: {t.full_name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="created_at">Sort: Newest</option>
              <option value="full_name">Sort: Name</option>
              <option value="member_code">Sort: Code</option>
            </select>
          </div>
        </div>

        <RippleButton
          type="button"
          onClick={() => {
            setCreatedInviteInfo(null);
            setCreateError('');
            setCreateOpen(true);
          }}
          className="fg-crimson-gradient-hover w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add New Member
        </RippleButton>
      </div>

      {/* Unified Members List (Mobile Cards + Desktop Table) */}
      <div className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
        {/* Mobile Card Stack */}
        <div className="md:hidden divide-y divide-[#292929]/70">
          {loading ? (
            <div className="py-10 text-center text-sm text-[#A1A1AA]">Loading members...</div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#A1A1AA]">
              No members match your current filters.
            </div>
          ) : (
            items.map((m) => (
              <div key={m.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => openDetail(m.id)}
                    className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <MemberAvatar name={m.full_name} photoUrl={m.photo_url} size="md" />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#F5F5F5] truncate">{m.full_name}</div>
                      <div className="font-mono text-xs text-[#A1A1AA]">{m.member_code}</div>
                    </div>
                  </button>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                      m.status === 'Active'
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : m.status === 'Pending Activation'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        : m.status === 'Offline'
                        ? 'bg-zinc-500/15 text-[#D4D4D8] border-[#3F3F46]'
                        : m.status === 'Suspended'
                        ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        : 'bg-zinc-800 text-[#A1A1AA] border-[#292929]'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-2 border-t border-[#292929]/60">
                  <div className="min-w-0">
                    <div className="text-[#71717A]">Contact</div>
                    <div className="text-[#D4D4D8] truncate mt-0.5">
                      {m.email || 'Offline roster'}
                    </div>
                    <div className="font-mono text-[#A1A1AA]">{m.phone || '—'}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[#71717A]">Plan & Expiry</div>
                    <div className="text-[#F5F5F5] truncate mt-0.5">{m.plan_name || 'No Plan'}</div>
                    <div className="font-mono tabular-nums text-[#A1A1AA]">
                      {m.subscription_status || 'Unassigned'}
                      {m.expiry_date ? ` · ${formatShortDate(m.expiry_date)}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                  <span>
                    Trainer:{' '}
                    <span className="text-[#F5F5F5] font-medium">{m.trainer_name || 'Floor Access'}</span>
                  </span>
                  {m.status === 'Pending Activation' && m.invite_code && m.invite_status === 'Unused' && (
                    <span className="font-mono text-[11px] text-[#E50914]">{m.invite_code}</span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openDetail(m.id)}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(m)}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(m)}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-red-400 bg-[#090909] border border-[#292929] rounded-lg hover:border-red-500/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Member</th>
                <th className="py-3.5 px-4 font-medium">Contact</th>
                <th className="py-3.5 px-4 font-medium">Plan & Expiry</th>
                <th className="py-3.5 px-4 font-medium">Trainer</th>
                <th className="py-3.5 px-4 font-medium">Account</th>
                <th className="py-3.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#292929]/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#A1A1AA]">
                    Loading members...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#A1A1AA]">
                    No members match your current filters.
                  </td>
                </tr>
              ) : (
                items.map((m, idx) => (
                  <motion.tr
                    key={m.id}
                    initial={prefersReduced ? false : { opacity: 0.01, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: Math.min(idx * 0.03, 0.24),
                      ease: FG_EASE,
                    }}
                    className="hover:bg-[#090909]/50 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => openDetail(m.id)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <MemberAvatar
                          name={m.full_name}
                          photoUrl={m.photo_url}
                          size="md"
                          className="group-hover:border-[#E50914]/60 transition-colors"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F5F5F5] group-hover:text-[#E50914] transition-colors truncate">
                            {m.full_name}
                          </div>
                          <div className="font-mono text-xs text-[#A1A1AA]">{m.member_code}</div>
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      {m.email ? (
                        <div className="flex items-center gap-1.5 text-[#D4D4D8]">
                          <span>{m.email}</span>
                          {Boolean(m.email_verified) && (
                            <span title="Email Verified">
                              <MailCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-[#71717A]">Offline roster (no email)</div>
                      )}
                      <div className="text-xs text-[#A1A1AA] font-mono">{m.phone || '—'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-[#F5F5F5]">{m.plan_name || 'No Plan'}</div>
                      <div className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                        {m.subscription_status ? (
                          <span
                            className={
                              m.subscription_status === 'Active'
                                ? 'text-emerald-400'
                                : m.subscription_status === 'Expired'
                                ? 'text-red-400'
                                : 'text-amber-400'
                            }
                          >
                            {m.subscription_status}
                          </span>
                        ) : (
                          'Unassigned'
                        )}
                        {m.expiry_date ? ` · ${formatShortDate(m.expiry_date)}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {m.trainer_name ? (
                        <div>
                          <div className="text-[#F5F5F5] font-medium">{m.trainer_name}</div>
                          <div className="text-xs text-[#E50914]">Personal Training</div>
                        </div>
                      ) : (
                        <div>
                          <div className="text-[#A1A1AA]">No PT</div>
                          <div className="text-xs text-[#71717A]">Floor Access</div>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          m.status === 'Active'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : m.status === 'Pending Activation'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                            : m.status === 'Offline'
                            ? 'bg-zinc-500/15 text-[#D4D4D8] border-[#3F3F46]'
                            : m.status === 'Suspended'
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            : 'bg-zinc-800 text-[#A1A1AA] border-[#292929]'
                        }`}
                      >
                        {m.status}
                      </span>
                      {m.status === 'Pending Activation' && m.invite_code && m.invite_status === 'Unused' && (
                        <div className="mt-1 font-mono text-[11px] text-[#A1A1AA]">
                          Invite: {m.invite_code}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openDetail(m.id)}
                          title="View Details"
                          className="p-1.5 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          title="Edit Member"
                          className="p-1.5 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-800 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          title="Delete Member"
                          className="p-1.5 text-zinc-400 hover:text-red-400 rounded-md hover:bg-zinc-800 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#292929] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#A1A1AA]">
          <span className="tabular-nums text-center sm:text-left">
            Showing {items.length} of {total} members
          </span>
          <div className="flex items-center justify-center sm:justify-end gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-md bg-[#090909] border border-[#292929] text-[#F5F5F5] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums px-1">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-md bg-[#090909] border border-[#292929] text-[#F5F5F5] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add New Member Modal */}
      <Modal
        open={createOpen}
        onClose={closeCreateModal}
        title={createdInviteInfo ? 'Member Invite Generated' : 'Add New Member'}
        subtitle={
          createdInviteInfo
            ? 'Share this single-use activation code so the member can set their password.'
            : createForm.isOffline
            ? 'Add a gym member directly to the unified roster with no website login.'
            : 'Pre-register a gym member and generate a single-use activation invite code.'
        }
        maxWidth="xl"
      >
        {createdInviteInfo ? (
          <div className="space-y-5">
            <div className="p-4 bg-[#090909] border border-[#E50914]/45 rounded-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#292929]">
                <div>
                  <div className="text-sm font-semibold text-[#F5F5F5]">
                    {createdInviteInfo.fullName}
                  </div>
                  <div className="text-xs font-mono text-[#A1A1AA]">
                    Member ID: {createdInviteInfo.memberCode}
                  </div>
                </div>
                <span className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/35">
                  Pending Activation
                </span>
              </div>

              <div>
                <div className="text-xs font-medium text-[#A1A1AA] mb-1.5">
                  Single-Use Invite Code
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex-1 px-3.5 py-2.5 bg-[#171719] border border-[#292929] rounded-lg font-mono text-lg font-bold tracking-widest text-[#E50914] select-all text-center sm:text-left">
                    {createdInviteInfo.inviteCode}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(createdInviteInfo.inviteCode, 'Invite code', 'create-code')
                    }
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold bg-[#171719] border border-[#292929] text-[#F5F5F5] rounded-lg hover:border-[#E50914] cursor-pointer"
                  >
                    {copiedKey === 'create-code' ? (
                      <Check className="w-4 h-4 text-[#E50914]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    Copy Code
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#A1A1AA]">
                <span>Valid until {formatDateTime(createdInviteInfo.expiresAt)}</span>
                <div className="flex flex-wrap items-center gap-3">
                  {emailDeliveryConfigured && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSendInviteEmail(createdInviteInfo.memberId)}
                      className="inline-flex items-center gap-1.5 text-[#E50914] hover:underline font-medium py-1 cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Send Invite Email
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        `Welcome to Fit Garage, ${createdInviteInfo.fullName}! Your Member ID is ${createdInviteInfo.memberCode}. Activate your account on the Fit Garage portal using Invite Code: ${createdInviteInfo.inviteCode}`,
                        'WhatsApp / Email invite message',
                        'create-msg'
                      )
                    }
                    className="text-[#E50914] hover:underline font-medium py-1 cursor-pointer"
                  >
                    Copy WhatsApp / Email Message
                  </button>
                </div>
              </div>
              {!emailDeliveryConfigured && (
                <div className="pt-2 border-t border-[#292929] text-[11px] text-[#A1A1AA]">
                  To send invite emails and 6-digit email OTPs automatically, add SMTP or Resend credentials in Settings -&gt; Secrets.
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setCreatedInviteInfo(null);
                  setCreateError('');
                }}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm text-[#D4D4D8] bg-[#090909] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
              >
                Add Another Member
              </button>
              <button
                type="button"
                onClick={closeCreateModal}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            {createError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{createError}</span>
              </div>
            )}

            {/* Offline Member Toggle Switch */}
            <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#090909] border border-[#292929]">
              <div>
                <div className="text-sm font-semibold text-[#F5F5F5]">
                  Offline Member (No website login)
                </div>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  {createForm.isOffline
                    ? 'Admin-managed roster entry using Full Name, +91 Phone Number, and Plan only.'
                    : 'Sends invite code & email OTP so the member can activate their Member Portal login.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={createForm.isOffline}
                aria-label="Offline Member (No website login)"
                onClick={() => {
                  setCreateError('');
                  setCreateForm((prev) => ({
                    ...prev,
                    isOffline: !prev.isOffline,
                    email: !prev.isOffline ? '' : prev.email,
                  }));
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
                  createForm.isOffline
                    ? 'bg-[#E50914] border-[#E50914]'
                    : 'bg-[#171719] border-[#3F3F46]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#F5F5F5] shadow transition-transform ${
                    createForm.isOffline ? 'translate-x-5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className={`grid grid-cols-1 ${createForm.isOffline ? '' : 'sm:grid-cols-2'} gap-4`}>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                  placeholder="Rohan Verma"
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                />
              </div>
              {!createForm.isOffline && (
                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required={!createForm.isOffline}
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    placeholder="rohan@example.com"
                    className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  +91 Phone Number {createForm.isOffline ? '*' : ''}
                </label>
                <input
                  type="tel"
                  required={createForm.isOffline}
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                  placeholder="+91 98640 11223"
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={createForm.dateOfBirth}
                  onChange={(e) => setCreateForm({ ...createForm, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Gender</label>
                <select
                  value={createForm.gender}
                  onChange={(e) => setCreateForm({ ...createForm, gender: e.target.value })}
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Street Address
              </label>
              <input
                type="text"
                value={createForm.address}
                onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                placeholder="Chhaygaon, Assam"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#292929]">
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Membership Plan {createForm.isOffline ? '*' : '(Optional)'}
                </label>
                <select
                  required={createForm.isOffline}
                  value={createForm.planId}
                  onChange={(e) => setCreateForm({ ...createForm, planId: e.target.value })}
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                >
                  <option value="">
                    {createForm.isOffline ? 'Select membership plan...' : 'No plan yet'}
                  </option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.price, currency)} / {p.duration_days}d)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  Payment Method
                </label>
                <select
                  value={createForm.paymentMethod}
                  onChange={(e) => setCreateForm({ ...createForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Online">Online</option>
                </select>
              </div>
            </div>
            <p className="text-xs text-[#A1A1AA]">
              {createForm.isOffline ? (
                <>
                  The member starts with <span className="text-[#F5F5F5] font-medium">Offline</span>{' '}
                  status in the unified table and cannot sign into the website unless online access
                  is enabled later.
                </>
              ) : (
                <>
                  The member starts with <span className="text-amber-300">Pending Activation</span>{' '}
                  status and receives a single-use <span className="font-mono">FG-XXXXXX</span>{' '}
                  invite code to set their own password.
                </>
              )}
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-2">
              <button
                type="button"
                onClick={closeCreateModal}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm text-[#D4D4D8] bg-[#090909] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
              >
                {busy
                  ? createForm.isOffline
                    ? 'Saving Offline Member...'
                    : 'Generating Invite...'
                  : createForm.isOffline
                  ? 'Add Offline Member'
                  : 'Pre-Register & Generate Invite'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={Boolean(editMember)}
        onClose={() => setEditMember(null)}
        title="Edit Member Profile"
        subtitle={editMember ? `${editMember.full_name} · ${editMember.member_code}` : undefined}
        maxWidth="lg"
      >
        <form onSubmit={handleEdit} className="space-y-4">
          {editMember && (editMember.account_type === 'offline' || editMember.status === 'Offline') && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#090909] border border-[#292929] rounded-xl">
              <div>
                <div className="text-xs font-semibold text-[#F5F5F5]">
                  Offline Membership (No Website Login)
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  Upgrade this member to an online portal account with email activation.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const id = editMember.id;
                  setEditMember(null);
                  openDetail(id, true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wide rounded-lg bg-[#E50914] text-[#F5F5F5] hover:bg-[#FF252F] cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                Enable Online Access
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4 p-3.5 bg-[#090909] border border-[#292929] rounded-xl">
            <MemberAvatar name={editForm.fullName || editMember?.full_name || ''} photoUrl={editForm.photoUrl} size="lg" />
            <div className="flex-1 min-w-[180px] space-y-1.5">
              <div className="text-xs font-medium text-[#F5F5F5]">Profile Photograph</div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F5] bg-[#171719] border border-[#292929] rounded-lg hover:border-[#E50914] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {editForm.photoUrl ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleEditPhotoUpload}
                    className="hidden"
                  />
                </label>
                {editForm.photoUrl && (
                  <button
                    type="button"
                    onClick={() => setEditForm({ ...editForm, photoUrl: '' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-400 bg-[#171719] border border-red-500/30 rounded-lg hover:bg-red-500/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#71717A]">PNG, JPG, or WEBP up to 2 MB.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                {editMember?.account_type === 'offline' || editMember?.status === 'Offline'
                  ? 'Email (Optional for Offline)'
                  : 'Email *'}
              </label>
              <input
                type="email"
                required={
                  editMember?.account_type !== 'offline' && editMember?.status !== 'Offline'
                }
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                placeholder={
                  editMember?.account_type === 'offline' ? 'No email (offline member)' : ''
                }
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Phone</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Date of Birth</label>
              <input
                type="date"
                value={editForm.dateOfBirth}
                onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Gender</label>
              <select
                value={editForm.gender}
                onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Address</label>
            <input
              type="text"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditMember(null)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm text-[#D4D4D8] bg-[#090909] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Member Details Modal */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData ? detailData.member.full_name : 'Member Details'}
        subtitle={
          detailData
            ? `${detailData.member.member_code} · ${detailData.member.email || 'Offline Member'} · Status: ${detailData.member.status}`
            : undefined
        }
        maxWidth="2xl"
      >
        {detailData && (
          <div className="space-y-6 text-sm">
            {/* Member Profile Card with Picture */}
            <div className="p-4 bg-[#090909] border border-[#292929] rounded-xl flex flex-wrap items-center gap-4">
              {detailData.member.photo_url ? (
                <button
                  type="button"
                  onClick={() =>
                    setPhotoPreview({
                      name: detailData.member.full_name,
                      url: detailData.member.photo_url,
                    })
                  }
                  title="Click to enlarge profile picture"
                  className="cursor-pointer rounded-full focus:outline-none focus:ring-2 focus:ring-[#E50914]"
                >
                  <MemberAvatar
                    name={detailData.member.full_name}
                    photoUrl={detailData.member.photo_url}
                    size="xl"
                    className="border-2 border-[#E50914]/50 hover:border-[#E50914] transition-colors"
                  />
                </button>
              ) : (
                <MemberAvatar
                  name={detailData.member.full_name}
                  photoUrl={detailData.member.photo_url}
                  size="xl"
                />
              )}

              <div className="flex-1 min-w-[200px] space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
                    {detailData.member.full_name}
                  </span>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#171719] border border-[#292929] text-[#E50914]">
                    {detailData.member.member_code}
                  </span>
                  {(detailData.member.account_type === 'offline' ||
                    detailData.member.status === 'Offline') && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-500/15 border border-[#3F3F46] text-[#D4D4D8]">
                      Offline Member
                    </span>
                  )}
                  {Boolean(detailData.member.email_verified) && (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                      <MailCheck className="w-3 h-3" />
                      Email Verified
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-[#A1A1AA]">
                  <div>
                    Email:{' '}
                    <span className="text-[#D4D4D8]">
                      {detailData.member.email || 'Offline roster (no email)'}
                    </span>
                  </div>
                  <div>
                    Phone:{' '}
                    <span className="font-mono text-[#D4D4D8]">
                      {detailData.member.phone || '—'}
                    </span>
                  </div>
                  <div>
                    Gender / DOB:{' '}
                    <span className="text-[#D4D4D8]">
                      {detailData.member.gender || '—'}
                      {detailData.member.date_of_birth
                        ? ` · ${formatShortDate(detailData.member.date_of_birth)}`
                        : ''}
                    </span>
                  </div>
                  <div>
                    Address:{' '}
                    <span className="text-[#D4D4D8]">{detailData.member.address || '—'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Status Actions + Reset Token */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#292929]">
              <div className="flex flex-wrap items-center gap-2">
                {detailData.member.status === 'Pending Activation' && (
                  <span className="px-3 py-1.5 text-xs font-bold uppercase tracking-wide rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300">
                    Pending Activation
                  </span>
                )}
                {detailData.member.status === 'Offline' && (
                  <span className="px-3 py-1.5 text-xs font-bold uppercase tracking-wide rounded-lg bg-zinc-500/15 border border-[#3F3F46] text-[#D4D4D8]">
                    Offline
                  </span>
                )}
                {(['Active', 'Suspended', 'Inactive'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={st === 'Active' && !detailData.member.has_password}
                    title={
                      st === 'Active' && !detailData.member.has_password
                        ? detailData.member.account_type === 'offline' ||
                          detailData.member.status === 'Offline'
                          ? 'Enable online access first so this member can activate portal login'
                          : 'Member must activate via their invite code before becoming Active'
                        : undefined
                    }
                    onClick={() => handleStatusChange(detailData.member.id, st)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                      detailData.member.status === st
                        ? 'bg-[#E50914] border-[#E50914] text-[#F5F5F5]'
                        : 'bg-[#090909] border-[#292929] text-[#D4D4D8] hover:text-[#F5F5F5] hover:border-[#3F3F46]'
                    }`}
                  >
                    Set {st}
                  </button>
                ))}
              </div>
              {Boolean(detailData.member.has_password) && (
                <button
                  type="button"
                  onClick={() => handleGenerateResetToken(detailData.member.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Generate Password Reset Code
                </button>
              )}
            </div>

            {detailData.member.account_type === 'offline' ||
            detailData.member.status === 'Offline' ? (
              <div className="p-4 bg-[#090909] border border-[#292929] rounded-xl space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-[#F5F5F5]">
                      Offline Membership — Website Login Disabled
                    </div>
                    <p className="text-[#A1A1AA] mt-0.5">
                      Convert this member to an online portal account while keeping all existing
                      plans and payments intact.
                    </p>
                  </div>
                  {!enableOnlineOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setEnableOnlineError('');
                        setEnableOnlineEmail(detailData.member.email || '');
                        setEnableOnlineOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Enable Online Access
                    </button>
                  )}
                </div>

                {enableOnlineOpen && (
                  <form
                    onSubmit={handleEnableOnline}
                    className="pt-3 border-t border-[#292929] space-y-3"
                  >
                    {enableOnlineError && (
                      <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/40 text-red-200 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        <span>{enableOnlineError}</span>
                      </div>
                    )}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="email"
                        required
                        value={enableOnlineEmail}
                        onChange={(e) => setEnableOnlineEmail(e.target.value)}
                        placeholder="Enter member's email address..."
                        className="w-full sm:flex-1 min-h-[42px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                      />
                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="submit"
                          disabled={enableOnlineBusy}
                          className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] cursor-pointer disabled:opacity-50"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          {enableOnlineBusy ? 'Enabling...' : 'Convert & Send Invite'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEnableOnlineOpen(false)}
                          className="w-full sm:w-auto min-h-[42px] px-3 py-2 text-xs text-[#D4D4D8] bg-[#171719] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              (!detailData.member.has_password || detailData.activeInvite) && (
                <div className="p-4 bg-[#090909] border border-[#292929] rounded-xl space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#F5F5F5]">Account Activation Invite</div>
                    {detailData.activeInvite ? (
                      <span
                        className={`px-2 py-0.5 font-mono text-[11px] rounded border ${
                          detailData.activeInvite.status === 'Unused'
                            ? 'bg-[#E50914]/15 text-[#E50914] border-[#E50914]/30'
                            : detailData.activeInvite.status === 'Used'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-red-500/15 text-red-400 border-red-500/30'
                        }`}
                      >
                        {detailData.activeInvite.status}
                      </span>
                    ) : (
                      <span className="text-[#A1A1AA]">No invite generated yet</span>
                    )}
                  </div>

                  {detailData.activeInvite?.status === 'Unused' && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg font-mono text-sm font-bold tracking-wider text-[#E50914] select-all">
                          {detailData.activeInvite.invite_code}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyToClipboard(
                              detailData.activeInvite.invite_code,
                              'Invite code',
                              'detail-code'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#171719] border border-[#292929] text-[#F5F5F5] rounded-lg hover:border-[#E50914] cursor-pointer"
                        >
                          {copiedKey === 'detail-code' ? (
                            <Check className="w-3.5 h-3.5 text-[#E50914]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copy Code
                        </button>
                      </div>
                      <div className="text-[#A1A1AA]">
                        Expires: {formatDateTime(detailData.activeInvite.expires_at)}
                      </div>
                    </>
                  )}

                  {detailData.activeInvite?.status === 'Used' && detailData.activeInvite.used_at && (
                    <div className="text-[#A1A1AA]">
                      Invite <span className="font-mono text-[#F5F5F5]">{detailData.activeInvite.invite_code}</span>{' '}
                      redeemed on {formatDateTime(detailData.activeInvite.used_at)}.
                    </div>
                  )}

                  {!detailData.member.has_password && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {detailData.activeInvite?.status === 'Unused' && emailDeliveryConfigured && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSendInviteEmail(detailData.member.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171719] border border-[#E50914]/40 text-[#E50914] rounded-lg hover:bg-[#E50914]/10 cursor-pointer disabled:opacity-50"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Send Invite Email
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRegenerateInvite(detailData.member.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171719] border border-[#292929] text-[#F5F5F5] rounded-lg hover:border-[#E50914] cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        {detailData.activeInvite?.status === 'Unused'
                          ? 'Regenerate Code'
                          : 'Generate New Invite'}
                      </button>
                      {detailData.activeInvite?.status === 'Unused' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRevokeInvite(detailData.member.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#171719] border border-red-500/40 text-red-400 rounded-lg hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Revoke Invite
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            )}

            {resetCodeInfo && (
              <div className="p-3.5 bg-[#090909] border border-[#292929] rounded-lg text-xs">
                <div className="font-semibold text-[#F5F5F5]">One-Time Password Reset Token</div>
                <div className="font-mono text-[#E50914] mt-1 select-all break-all">
                  {resetCodeInfo.token}
                </div>
                <div className="text-[#A1A1AA] mt-1">
                  Share securely with member. Expires at {formatDateTime(resetCodeInfo.expiresAt)}.
                </div>
              </div>
            )}

            {/* Quick Assign Membership / Trainer / Workout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleAssignPlan}
                className="p-4 bg-[#090909] border border-[#292929] rounded-lg space-y-3"
              >
                <div className="font-semibold text-[#F5F5F5]">Assign / Renew Membership</div>
                <select
                  required
                  value={assignPlanForm.planId}
                  onChange={(e) => setAssignPlanForm({ ...assignPlanForm, planId: e.target.value })}
                  className="w-full px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                >
                  <option value="">Select plan...</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.price, currency)} · {p.duration_days}d)
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={assignPlanForm.paymentMethod}
                    onChange={(e) =>
                      setAssignPlanForm({ ...assignPlanForm, paymentMethod: e.target.value })
                    }
                    className="px-2.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Online">Online</option>
                  </select>
                  <select
                    value={assignPlanForm.paymentStatus}
                    onChange={(e) =>
                      setAssignPlanForm({ ...assignPlanForm, paymentStatus: e.target.value })
                    }
                    className="px-2.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  >
                    <option value="Completed">Paid Now</option>
                    <option value="Pending">Mark Pending</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 text-xs font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
                >
                  Assign Plan
                </button>
              </form>

              <div className="p-4 bg-[#090909] border border-[#292929] rounded-lg space-y-3">
                <div className="font-semibold text-[#F5F5F5]">Coach & Workout Assignment</div>
                <div className="flex gap-2">
                  <select
                    value={assignTrainerId}
                    onChange={(e) => setAssignTrainerId(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  >
                    <option value="">No PT (Floor Access Only)</option>
                    {trainers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAssignTrainer}
                    className="px-3 py-2 text-xs font-semibold bg-[#171719] border border-[#292929] text-[#F5F5F5] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                <div className="flex gap-2">
                  <select
                    value={assignWorkoutId}
                    onChange={(e) => setAssignWorkoutId(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  >
                    <option value="">Select workout plan...</option>
                    {workouts.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAssignWorkout}
                    className="px-3 py-2 text-xs font-semibold bg-[#171719] border border-[#292929] text-[#F5F5F5] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                  >
                    Assign
                  </button>
                </div>
              </div>
            </div>

            {/* Subscription History */}
            <div>
              <h3 className="font-semibold text-[#F5F5F5] mb-2">Membership History</h3>
              <div className="border border-[#292929] rounded-lg overflow-x-auto">
                <table className="w-full min-w-[420px] text-xs text-left">
                  <thead className="bg-[#090909] text-[#A1A1AA]">
                    <tr>
                      <th className="py-2 px-3">Plan</th>
                      <th className="py-2 px-3">Start</th>
                      <th className="py-2 px-3">Expiry</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#292929]">
                    {detailData.subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-[#71717A]">
                          No subscriptions yet.
                        </td>
                      </tr>
                    ) : (
                      detailData.subscriptions.map((s: any) => (
                        <tr key={s.id}>
                          <td className="py-2 px-3 text-[#F5F5F5]">{s.plan_name}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#D4D4D8]">
                            {formatShortDate(s.start_date)}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#D4D4D8]">
                            {formatShortDate(s.expiry_date)}
                          </td>
                          <td className="py-2 px-3 font-medium text-[#F5F5F5]">{s.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payments History */}
            <div>
              <h3 className="font-semibold text-[#F5F5F5] mb-2">Payments</h3>
              <div className="border border-[#292929] rounded-lg overflow-x-auto">
                <table className="w-full min-w-[440px] text-xs text-left">
                  <thead className="bg-[#090909] text-[#A1A1AA]">
                    <tr>
                      <th className="py-2 px-3">Receipt</th>
                      <th className="py-2 px-3">Method</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#292929]">
                    {detailData.payments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-3 px-3 text-[#71717A]">
                          No payments recorded.
                        </td>
                      </tr>
                    ) : (
                      detailData.payments.map((p: any) => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-mono text-[#F5F5F5]">{p.receipt_number}</td>
                          <td className="py-2 px-3 text-[#D4D4D8]">{p.method}</td>
                          <td className="py-2 px-3 text-[#D4D4D8]">{p.status}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F5F5F5]">
                            {formatCurrency(p.amount, currency)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(p.id)}
                              className="text-[#E50914] hover:underline cursor-pointer font-medium py-1"
                            >
                              Receipt
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Full-Size Member Photo Modal */}
      <Modal
        open={Boolean(photoPreview)}
        onClose={() => setPhotoPreview(null)}
        title={photoPreview?.name || 'Member Photo'}
        subtitle="Member Profile Photograph"
        maxWidth="md"
      >
        {photoPreview && (
          <div className="flex justify-center bg-[#090909] border border-[#292929] rounded-xl p-3">
            <img
              src={photoPreview.url}
              alt={photoPreview.name}
              referrerPolicy="no-referrer"
              className="max-h-[70vh] w-auto rounded-lg object-contain"
            />
          </div>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Delete Member Account"
        description={`Are you sure you want to permanently delete ${deleteTarget?.full_name} (${deleteTarget?.member_code}) and all associated records? This cannot be undone.`}
      />
    </div>
  );
}
