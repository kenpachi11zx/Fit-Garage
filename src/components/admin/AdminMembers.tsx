import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, Edit3, Trash2, KeyRound } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { MemberRow, MembershipPlan, TrainerProfile, WorkoutPlan } from '../../types.ts';
import { apiRequest, formatCurrency, formatDateTime, formatShortDate } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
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
  const [editMember, setEditMember] = useState<MemberRow | null>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<MemberRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetCodeInfo, setResetCodeInfo] = useState<{ token: string; expiresAt: string } | null>(null);

  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    status: 'Active',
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
      }>(`/api/admin/members?${params.toString()}`);
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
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

  async function openDetail(memberId: number) {
    setResetCodeInfo(null);
    try {
      const res = await apiRequest<any>(`/api/admin/members/${memberId}`);
      setDetailData(res);
      setAssignTrainerId(res.assignedTrainer?.id ? String(res.assignedTrainer.id) : '');
      setAssignWorkoutId(res.assignedWorkouts?.[0]?.id ? String(res.assignedWorkouts[0].id) : '');
    } catch (err: any) {
      showError(err.message || 'Failed to load member details.');
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          planId: createForm.planId ? Number(createForm.planId) : undefined,
        }),
      });
      showSuccess('Member created successfully.');
      setCreateOpen(false);
      setCreateForm({
        fullName: '',
        email: '',
        password: '',
        phone: '',
        dateOfBirth: '',
        gender: 'Male',
        address: '',
        status: 'Active',
        planId: '',
        paymentMethod: 'Cash',
      });
      loadMembers();
    } catch (err: any) {
      showError(err.message || 'Failed to create member.');
    } finally {
      setBusy(false);
    }
  }

  function startEdit(m: MemberRow) {
    setEditMember(m);
    setEditForm({
      fullName: m.full_name,
      email: m.email,
      phone: m.phone || '',
      dateOfBirth: m.date_of_birth || '',
      gender: m.gender || 'Prefer not to say',
      address: m.address || '',
      emergencyContact: m.emergency_contact || '',
    });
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

  async function handleStatusChange(memberId: number, status: 'Active' | 'Suspended' | 'Inactive') {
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

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#9DA5A8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, email, phone..."
              className="w-full pl-9 pr-3.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          >
            <option value="All">Account: All</option>
            <option value="Active">Account: Active</option>
            <option value="Suspended">Account: Suspended</option>
            <option value="Inactive">Account: Inactive</option>
          </select>

          <select
            value={subFilter}
            onChange={(e) => {
              setSubFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          >
            <option value="created_at">Sort: Newest</option>
            <option value="full_name">Sort: Name</option>
            <option value="member_code">Sort: Code</option>
          </select>
        </div>

        <RippleButton
          type="button"
          onClick={() => setCreateOpen(true)}
          className="fg-crimson-gradient-hover inline-flex items-center gap-2 px-4 py-2 text-sm font-bold uppercase tracking-wide rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Member
        </RippleButton>
      </div>

      {/* Table */}
      <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-[#9DA5A8] border-b border-[#2A3134]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Member</th>
                <th className="py-3.5 px-4 font-medium">Contact</th>
                <th className="py-3.5 px-4 font-medium">Plan & Expiry</th>
                <th className="py-3.5 px-4 font-medium">Trainer</th>
                <th className="py-3.5 px-4 font-medium">Account</th>
                <th className="py-3.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A3134]/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#9DA5A8]">
                    Loading members...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#9DA5A8]">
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
                    className="hover:bg-[#101314]/50 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#F2F2EC]">{m.full_name}</div>
                      <div className="font-mono text-xs text-[#9DA5A8]">{m.member_code}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-[#C4CBC9]">{m.email}</div>
                      <div className="text-xs text-[#9DA5A8] font-mono">{m.phone || '—'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-[#F2F2EC]">{m.plan_name || 'No Plan'}</div>
                      <div className="text-xs font-mono tabular-nums text-[#9DA5A8]">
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
                          <div className="text-[#F2F2EC] font-medium">{m.trainer_name}</div>
                          <div className="text-xs text-[#C7F36B]">Personal Training</div>
                        </div>
                      ) : (
                        <div>
                          <div className="text-[#9DA5A8]">No PT</div>
                          <div className="text-xs text-[#7D8689]">Floor Access</div>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          m.status === 'Active'
                            ? 'text-emerald-400'
                            : m.status === 'Suspended'
                            ? 'text-amber-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {m.status}
                      </span>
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
        <div className="px-4 py-3 border-t border-[#2A3134] flex items-center justify-between text-xs text-[#9DA5A8]">
          <span className="tabular-nums">
            Showing {items.length} of {total} members
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-md bg-[#101314] border border-[#2A3134] text-[#F2F2EC] disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-md bg-[#101314] border border-[#2A3134] text-[#F2F2EC] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add Member Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add New Member"
        subtitle="Creates member login, profile, and optional initial membership."
        maxWidth="xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={createForm.fullName}
                onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Email *</label>
              <input
                type="email"
                required
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Initial Password (min 8 chars) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Phone</label>
              <input
                type="tel"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Date of Birth</label>
              <input
                type="date"
                value={createForm.dateOfBirth}
                onChange={(e) => setCreateForm({ ...createForm, dateOfBirth: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Gender</label>
              <select
                value={createForm.gender}
                onChange={(e) => setCreateForm({ ...createForm, gender: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Account Status</label>
              <select
                value={createForm.status}
                onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Address</label>
            <input
              type="text"
              value={createForm.address}
              onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#2A3134]">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Initial Membership Plan (Optional)
              </label>
              <select
                value={createForm.planId}
                onChange={(e) => setCreateForm({ ...createForm, planId: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="">No plan yet</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.price, currency)} / {p.duration_days}d)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Payment Method</label>
              <select
                value={createForm.paymentMethod}
                onChange={(e) => setCreateForm({ ...createForm, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Online">Online</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Create Member'}
            </button>
          </div>
        </form>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Email *</label>
              <input
                type="email"
                required
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Phone</label>
              <input
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Date of Birth</label>
              <input
                type="date"
                value={editForm.dateOfBirth}
                onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Gender</label>
              <select
                value={editForm.gender}
                onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Address</label>
            <input
              type="text"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditMember(null)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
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
            ? `${detailData.member.member_code} · ${detailData.member.email} · Status: ${detailData.member.status}`
            : undefined
        }
        maxWidth="2xl"
      >
        {detailData && (
          <div className="space-y-6 text-sm">
            {/* Status Actions + Reset Token */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#2A3134]">
              <div className="flex flex-wrap items-center gap-2">
                {(['Active', 'Suspended', 'Inactive'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleStatusChange(detailData.member.id, st)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      detailData.member.status === st
                        ? 'bg-[#C7F36B] border-[#C7F36B] text-[#101314]'
                        : 'bg-[#101314] border-[#2A3134] text-[#C4CBC9] hover:text-[#F2F2EC] hover:border-[#424B4F]'
                    }`}
                  >
                    Set {st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => handleGenerateResetToken(detailData.member.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F2F2EC] bg-[#101314] border border-[#2A3134] rounded-lg hover:border-[#424B4F] cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Generate Password Reset Code
              </button>
            </div>

            {resetCodeInfo && (
              <div className="p-3.5 bg-[#101314] border border-[#2A3134] rounded-lg text-xs">
                <div className="font-semibold text-[#F2F2EC]">One-Time Password Reset Token</div>
                <div className="font-mono text-[#C7F36B] mt-1 select-all break-all">
                  {resetCodeInfo.token}
                </div>
                <div className="text-[#9DA5A8] mt-1">
                  Share securely with member. Expires at {formatDateTime(resetCodeInfo.expiresAt)}.
                </div>
              </div>
            )}

            {/* Quick Assign Membership / Trainer / Workout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleAssignPlan}
                className="p-4 bg-[#101314] border border-[#2A3134] rounded-lg space-y-3"
              >
                <div className="font-semibold text-[#F2F2EC]">Assign / Renew Membership</div>
                <select
                  required
                  value={assignPlanForm.planId}
                  onChange={(e) => setAssignPlanForm({ ...assignPlanForm, planId: e.target.value })}
                  className="w-full px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="px-2.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="px-2.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
                  >
                    <option value="Completed">Paid Now</option>
                    <option value="Pending">Mark Pending</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 text-xs font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
                >
                  Assign Plan
                </button>
              </form>

              <div className="p-4 bg-[#101314] border border-[#2A3134] rounded-lg space-y-3">
                <div className="font-semibold text-[#F2F2EC]">Coach & Workout Assignment</div>
                <div className="flex gap-2">
                  <select
                    value={assignTrainerId}
                    onChange={(e) => setAssignTrainerId(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="px-3 py-2 text-xs font-semibold bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] rounded-lg hover:border-[#424B4F] cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                <div className="flex gap-2">
                  <select
                    value={assignWorkoutId}
                    onChange={(e) => setAssignWorkoutId(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-xs text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
                    className="px-3 py-2 text-xs font-semibold bg-[#191E20] border border-[#2A3134] text-[#F2F2EC] rounded-lg hover:border-[#424B4F] cursor-pointer"
                  >
                    Assign
                  </button>
                </div>
              </div>
            </div>

            {/* Subscription History */}
            <div>
              <h3 className="font-semibold text-[#F2F2EC] mb-2">Membership History</h3>
              <div className="border border-[#2A3134] rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#101314] text-[#9DA5A8]">
                    <tr>
                      <th className="py-2 px-3">Plan</th>
                      <th className="py-2 px-3">Start</th>
                      <th className="py-2 px-3">Expiry</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A3134]">
                    {detailData.subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-[#7D8689]">
                          No subscriptions yet.
                        </td>
                      </tr>
                    ) : (
                      detailData.subscriptions.map((s: any) => (
                        <tr key={s.id}>
                          <td className="py-2 px-3 text-[#F2F2EC]">{s.plan_name}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#C4CBC9]">
                            {formatShortDate(s.start_date)}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#C4CBC9]">
                            {formatShortDate(s.expiry_date)}
                          </td>
                          <td className="py-2 px-3 font-medium text-[#F2F2EC]">{s.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Payments History */}
            <div>
              <h3 className="font-semibold text-[#F2F2EC] mb-2">Payments</h3>
              <div className="border border-[#2A3134] rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#101314] text-[#9DA5A8]">
                    <tr>
                      <th className="py-2 px-3">Receipt</th>
                      <th className="py-2 px-3">Method</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A3134]">
                    {detailData.payments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-3 px-3 text-[#7D8689]">
                          No payments recorded.
                        </td>
                      </tr>
                    ) : (
                      detailData.payments.map((p: any) => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-mono text-[#F2F2EC]">{p.receipt_number}</td>
                          <td className="py-2 px-3 text-[#C4CBC9]">{p.method}</td>
                          <td className="py-2 px-3 text-[#C4CBC9]">{p.status}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F2F2EC]">
                            {formatCurrency(p.amount, currency)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(p.id)}
                              className="text-[#C7F36B] hover:underline cursor-pointer font-medium"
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
