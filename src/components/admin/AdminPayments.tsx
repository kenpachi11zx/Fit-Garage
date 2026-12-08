import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Receipt, CheckCircle2 } from 'lucide-react';
import type { MemberRow, MembershipPlan, PaymentRecord } from '../../types.ts';
import { apiRequest, formatCurrency, formatDateTime } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { Modal } from '../ui/Modal.tsx';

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
        <div className="p-5 bg-[#191E20] border border-[#2A3134] rounded-xl">
          <div className="text-xs text-[#9DA5A8]">Monthly Revenue</div>
          <div className="font-mono text-2xl font-bold text-[#C7F36B] mt-1.5 tabular-nums">
            {formatCurrency(summary.monthlyTotal, currency)}
          </div>
        </div>
        <div className="p-5 bg-[#191E20] border border-[#2A3134] rounded-xl">
          <div className="text-xs text-[#9DA5A8]">Yearly Revenue</div>
          <div className="font-mono text-2xl font-bold text-[#F2F2EC] mt-1.5 tabular-nums">
            {formatCurrency(summary.yearlyTotal, currency)}
          </div>
        </div>
        <div className="p-5 bg-[#191E20] border border-[#2A3134] rounded-xl">
          <div className="text-xs text-[#9DA5A8]">Pending Verification</div>
          <div className="font-mono text-2xl font-bold text-amber-400 mt-1.5 tabular-nums">
            {formatCurrency(summary.pendingTotal, currency)}
          </div>
        </div>
      </div>

      {/* Filters & Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#9DA5A8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search receipt #, member, txn ref..."
              className="w-full pl-9 pr-3.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          >
            <option value="All">Method: All</option>
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Online">Online</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          >
            <option value="All">Status: All</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setRecordOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
          Record Payment
        </button>
      </div>

      {/* Ledger Table */}
      <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-[#9DA5A8] border-b border-[#2A3134]">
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
            <tbody className="divide-y divide-[#2A3134]/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#9DA5A8]">
                    Loading transactions...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#9DA5A8]">
                    No payments found.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#101314]/50">
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-xs text-[#F2F2EC]">{p.receipt_number}</div>
                      <div className="font-mono text-[11px] text-[#7D8689]">{p.transaction_ref}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#F2F2EC]">{p.member_name}</div>
                      <div className="text-xs text-[#9DA5A8] font-mono">
                        {p.member_code} · {formatDateTime(p.paid_at)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#C4CBC9]">{p.plan_name || 'Direct Payment'}</td>
                    <td className="py-3.5 px-4 text-[#C4CBC9]">{p.method}</td>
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
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-[#F2F2EC] tabular-nums">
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#F2F2EC] bg-[#101314] border border-[#2A3134] rounded-md hover:border-[#C7F36B] hover:text-[#C7F36B] cursor-pointer transition-colors"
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
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Member *</label>
            <select
              required
              value={form.memberId}
              onChange={(e) => setForm({ ...form, memberId: e.target.value })}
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
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Linked Plan (Optional)
              </label>
              <select
                value={form.planId}
                onChange={(e) => handlePlanSelect(e.target.value)}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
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
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Method</label>
              <select
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
              >
                <option value="Completed">Completed</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">
              Transaction Reference / UPI UTR (Optional)
            </label>
            <input
              type="text"
              value={form.transactionRef}
              onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
              placeholder="Auto-generated if blank"
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm font-mono text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#9DA5A8] mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRecordOpen(false)}
              className="px-4 py-2 text-sm text-[#C4CBC9] bg-[#101314] border border-[#2A3134] rounded-lg cursor-pointer hover:border-[#424B4F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
