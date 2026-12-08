import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, Check, RefreshCw } from 'lucide-react';
import type { MemberRow, MembershipPlan } from '../../types.ts';
import { apiRequest, formatCurrency } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

export function AdminPlans({ currency }: { currency: string }) {
  const { showSuccess, showError } = useToast();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MembershipPlan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MembershipPlan | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    name: '',
    tagline: '',
    durationDays: '30',
    price: '2499',
    features: '',
    isPublic: true,
    isActive: true,
  });

  const [assignForm, setAssignForm] = useState({
    memberId: '',
    planId: '',
    startDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'Cash',
    paymentStatus: 'Completed',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, membersRes] = await Promise.all([
        apiRequest<{ plans: MembershipPlan[] }>('/api/admin/plans'),
        apiRequest<{ items: MemberRow[] }>('/api/admin/members?limit=50'),
      ]);
      setPlans(plansRes.plans);
      setMembers(membersRes.items);
    } catch (err: any) {
      showError(err.message || 'Failed to load membership plans.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: '',
      tagline: '',
      durationDays: '30',
      price: '2499',
      features: '',
      isPublic: true,
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(p: MembershipPlan) {
    setEditing(p);
    setForm({
      name: p.name,
      tagline: p.tagline,
      durationDays: String(p.duration_days),
      price: String(p.price),
      features: p.features.join('\n'),
      isPublic: Boolean(p.is_public),
      isActive: Boolean(p.is_active),
    });
    setModalOpen(true);
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        tagline: form.tagline,
        durationDays: Number(form.durationDays),
        price: Number(form.price),
        features: form.features,
        isPublic: form.isPublic,
        isActive: form.isActive,
      };
      if (editing) {
        await apiRequest(`/api/admin/plans/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showSuccess('Membership plan updated.');
      } else {
        await apiRequest('/api/admin/plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showSuccess('Membership plan created.');
      }
      setModalOpen(false);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to save plan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/plans/${deleteTarget.id}`, { method: 'DELETE' });
      showSuccess('Membership plan deleted.');
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Unable to delete plan.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/subscriptions/assign', {
        method: 'POST',
        body: JSON.stringify({
          memberId: Number(assignForm.memberId),
          planId: Number(assignForm.planId),
          startDate: assignForm.startDate,
          paymentMethod: assignForm.paymentMethod,
          paymentStatus: assignForm.paymentStatus,
          notes: assignForm.notes,
        }),
      });
      showSuccess(res.message);
      setAssignOpen(false);
      loadData();
    } catch (err: any) {
      showError(err.message || 'Failed to assign membership.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[#F2F2EC]">
            Membership Plans & Renewals
          </h2>
          <p className="text-sm text-[#9DA5A8]">
            Configure durations, pricing, public visibility, and assign plans to members.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setAssignOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#F2F2EC] bg-[#191E20] border border-[#2A3134] rounded-lg hover:border-[#424B4F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Assign / Renew Plan
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create Plan
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[#9DA5A8] py-8">Loading plans...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {plans.map((p) => (
            <div
              key={p.id}
              className="p-6 bg-[#191E20] border border-[#2A3134] rounded-xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-2xl font-bold uppercase text-[#F2F2EC]">
                      {p.name}
                    </h3>
                    <p className="text-xs text-[#9DA5A8] mt-0.5">
                      {p.duration_days} Days · {p.is_public ? 'Public Website' : 'Internal Only'} ·{' '}
                      {p.is_active ? 'Active' : 'Disabled'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="p-1.5 text-[#9DA5A8] hover:text-[#F2F2EC] rounded-md hover:bg-[#101314] cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="p-1.5 text-[#9DA5A8] hover:text-red-400 rounded-md hover:bg-[#101314] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 pb-4 border-b border-[#2A3134] flex items-baseline justify-between">
                  <span className="font-mono text-3xl font-bold text-[#F2F2EC] tabular-nums">
                    {formatCurrency(p.price, currency)}
                  </span>
                  <span className="font-mono text-xs text-[#C7F36B] tabular-nums">
                    {p.active_subscribers ?? 0} active members
                  </span>
                </div>

                <ul className="mt-4 space-y-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-[#C4CBC9]">
                      <Check className="w-4 h-4 text-[#C7F36B] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Plan Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Membership Plan' : 'Create Membership Plan'}
        maxWidth="lg"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Plan Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Tagline</label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Duration (Days) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={form.durationDays}
                onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Price ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                step="1"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
              Features (one per line)
            </label>
            <textarea
              rows={4}
              value={form.features}
              onChange={(e) => setForm({ ...form, features: e.target.value })}
              placeholder="Unlimited floor access&#10;Assigned workout split"
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div className="flex flex-wrap gap-6 text-sm text-[#C4CBC9]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
              />
              Display on public website
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Plan active for enrollment
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Save Plan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign / Renew Modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign or Renew Membership"
        subtitle="Expiry date is calculated automatically from start date + plan duration."
        maxWidth="lg"
      >
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Member *</label>
            <select
              required
              value={assignForm.memberId}
              onChange={(e) => setAssignForm({ ...assignForm, memberId: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            >
              <option value="">Choose member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.member_code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Plan *</label>
              <select
                required
                value={assignForm.planId}
                onChange={(e) => setAssignForm({ ...assignForm, planId: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="">Choose plan...</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.price, currency)} · {p.duration_days}d)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={assignForm.startDate}
                onChange={(e) => setAssignForm({ ...assignForm, startDate: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Payment Method</label>
              <select
                value={assignForm.paymentMethod}
                onChange={(e) => setAssignForm({ ...assignForm, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Payment Status</label>
              <select
                value={assignForm.paymentStatus}
                onChange={(e) => setAssignForm({ ...assignForm, paymentStatus: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Completed">Completed (Activate Now)</option>
                <option value="Pending">Pending Verification</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Notes</label>
            <input
              type="text"
              value={assignForm.notes}
              onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
              placeholder="Renewal or front-desk receipt note"
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAssignOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              {busy ? 'Processing...' : 'Confirm Assignment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={busy}
        title="Delete Membership Plan"
        description={`Delete "${deleteTarget?.name}"? Plans currently linked to historical subscriptions cannot be removed and should be disabled instead.`}
      />
    </div>
  );
}
