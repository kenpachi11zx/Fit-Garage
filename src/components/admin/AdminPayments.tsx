import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Receipt, CheckCircle2 } from 'lucide-react';
import type { MemberRow, MembershipPlan, PaymentRecord } from '../../types.ts';
import { apiRequest, formatCurrency, formatDateTime } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';
import { MemberAvatar } from '../ui/MemberAvatar.tsx';

interface AdminPaymentsProps {
  currency: string;
  onOpenReceipt: (paymentId: number) => void;
}

export function AdminPayments({ currency, onOpenReceipt }: AdminPaymentsProps) {
  const { showSuccess, showError } = useToast();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [summary, setSummary] = useState({ monthlyTotal: 0, yearlyTotal: 0, pendingTotal: 0 });
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [methodFilter, setMethodFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [recordOpen, setRecordOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    memberId: '',
    planId: '',
    amount: '',
    method: 'Cash',
    status: 'Completed',
    transactionRef: '',
    notes: '',
  });

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        method: methodFilter,
        status: statusFilter,
      });
      const res = await apiRequest<{
        payments: PaymentRecord[];
        summary: { monthlyTotal: number; yearlyTotal: number; pendingTotal: number };
      }>(`/api/admin/payments?${params.toString()}`);
      setPayments(res.payments);
      setSummary(res.summary);
    } catch (err: any) {
      showError(err.message || 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }, [q, methodFilter, statusFilter, showError]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    apiRequest<{ items: MemberRow[] }>('/api/admin/members?limit=50')
      .then((r) => setMembers(r.items))
      .catch(() => {});
    apiRequest<{ plans: MembershipPlan[] }>('/api/admin/plans')
      .then((r) => setPlans(r.plans))
      .catch(() => {});
  }, []);

  function handlePlanSelect(planIdStr: string) {
    const found = plans.find((p) => String(p.id) === planIdStr);
    setForm((f) => ({
      ...f,
      planId: planIdStr,
      amount: found ? String(found.price) : f.amount,
    }));
  }

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify({
          memberId: Number(form.memberId),
          planId: form.planId ? Number(form.planId) : undefined,
          amount: Number(form.amount),
          method: form.method,
          status: form.status,
          transactionRef: form.transactionRef,
          notes: form.notes,
        }),
      });
      showSuccess('Payment recorded.');
      setRecordOpen(false);
      setForm({
        memberId: '',
        planId: '',
        amount: '',
        method: 'Cash',
        status: 'Completed',
        transactionRef: '',
        notes: '',
      });
      loadPayments();
    } catch (err: any) {
      showError(err.message || 'Failed to record payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(paymentId: number) {
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/payments/${paymentId}/verify`, {
        method: 'POST',
      });
      showSuccess(res.message);
      loadPayments();
    } catch (err: any) {
      showError(err.message || 'Failed to verify payment.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Revenue Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-[#171719] border border-[#292929] rounded-xl">
          <div className="text-xs text-[#A1A1AA]">Monthly Revenue</div>
          <div className="font-mono text-2xl font-bold text-[#E50914] mt-1.5 tabular-nums">
            {formatCurrency(summary.monthlyTotal, currency)}
          </div>
        </div>
        <div className="p-5 bg-[#171719] border border-[#292929] rounded-xl">
          <div className="text-xs text-[#A1A1AA]">Yearly Revenue</div>
          <div className="font-mono text-2xl font-bold text-[#F5F5F5] mt-1.5 tabular-nums">
            {formatCurrency(summary.yearlyTotal, currency)}
          </div>
        </div>
        <div className="p-5 bg-[#171719] border border-[#292929] rounded-xl">
          <div className="text-xs text-[#A1A1AA]">Pending Verification</div>
          <div className="font-mono text-2xl font-bold text-amber-400 mt-1.5 tabular-nums">
            {formatCurrency(summary.pendingTotal, currency)}
          </div>
        </div>
      </div>

      {/* Filters & Action */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 flex-1">
          <div className="relative w-full sm:min-w-[220px] sm:flex-1 sm:max-w-sm">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search receipt #, member, txn ref..."
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3">
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="All">Method: All</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Online">Online</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            >
              <option value="All">Status: All</option>
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="Failed">Failed</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRecordOpen(true)}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      {/* Ledger (Mobile Cards + Desktop Table) */}
      <div className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
        <div className="md:hidden divide-y divide-[#292929]/70">
          {loading ? (
            <div className="py-10 text-center text-sm text-[#A1A1AA]">Loading transactions...</div>
          ) : payments.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#A1A1AA]">No payments found.</div>
          ) : (
            payments.map((p) => (
              <div key={p.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar
                      name={p.member_name || ''}
                      photoUrl={p.member_photo_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-[#F5F5F5] truncate">
                        {p.member_name}
                      </div>
                      <div className="font-mono text-xs text-[#A1A1AA]">
                        {p.member_code} · {p.receipt_number}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-bold text-[#F5F5F5] tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        p.status === 'Completed'
                          ? 'text-emerald-400'
                          : p.status === 'Pending'
                          ? 'text-amber-400'
                          : 'text-red-400'
                      }`}
                    >
                      {p.status}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA] pt-2 border-t border-[#292929]/60">
                  <span>
                    {p.plan_name || 'Direct Payment'} · {p.method}
                  </span>
                  <span className="font-mono text-[11px]">{formatDateTime(p.paid_at)}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {p.status === 'Pending' && (
                    <button
                      type="button"
                      onClick={() => handleVerify(p.id)}
                      className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-lg hover:bg-emerald-900/50 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verify
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(p.id)}
                    className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#E50914] hover:text-[#E50914] cursor-pointer transition-colors"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    View Receipt
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Receipt & Ref</th>
                <th className="py-3.5 px-4 font-medium">Member</th>
                <th className="py-3.5 px-4 font-medium">Plan</th>
                <th className="py-3.5 px-4 font-medium">Method</th>
                <th className="py-3.5 px-4 font-medium">Status</th>
                <th className="py-3.5 px-4 font-medium text-right">Amount</th>
                <th className="py-3.5 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#292929]/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#A1A1AA]">
                    Loading transactions...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#A1A1AA]">
                    No payments found.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#090909]/50">
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-xs text-[#F5F5F5]">{p.receipt_number}</div>
                      <div className="font-mono text-[11px] text-[#71717A]">{p.transaction_ref}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          name={p.member_name || ''}
                          photoUrl={p.member_photo_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F5F5F5] truncate">{p.member_name}</div>
                          <div className="text-xs text-[#A1A1AA] font-mono">
                            {p.member_code} · {formatDateTime(p.paid_at)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#D4D4D8]">{p.plan_name || 'Direct Payment'}</td>
                    <td className="py-3.5 px-4 text-[#D4D4D8]">{p.method}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          p.status === 'Completed'
                            ? 'text-emerald-400'
                            : p.status === 'Pending'
                            ? 'text-amber-400'
                            : 'text-red-400'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#F5F5F5] tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        {p.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => handleVerify(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-md hover:bg-emerald-900/50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verify
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(p.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-md hover:border-[#E50914] hover:text-[#E50914] cursor-pointer transition-colors"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title="Record Payment"
        subtitle="Cash, UPI, or Online transaction entry with automatic receipt generation."
        maxWidth="lg"
      >
        <form onSubmit={handleRecord} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Member *</label>
            <select
              required
              value={form.memberId}
              onChange={(e) => setForm({ ...form, memberId: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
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
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Linked Plan (Optional)
              </label>
              <select
                value={form.planId}
                onChange={(e) => handlePlanSelect(e.target.value)}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              >
                <option value="">None / Custom Payment</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.price, currency)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Method</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              >
                <option value="Completed">Completed</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
              Transaction Reference / UPI UTR (Optional)
            </label>
            <input
              type="text"
              value={form.transactionRef}
              onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
              placeholder="Auto-generated if blank"
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRecordOpen(false)}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm text-[#D4D4D8] bg-[#090909] border border-[#292929] rounded-lg cursor-pointer hover:border-[#3F3F46]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
