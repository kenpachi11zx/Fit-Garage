import React, { useCallback, useEffect, useState } from 'react';
import { LogIn, LogOut, Search } from 'lucide-react';
import type { AttendanceRecord, MemberRow } from '../../types.ts';
import { apiRequest, formatDateTime, formatShortDate } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';

export function AdminAttendance() {
  const { showSuccess, showError } = useToast();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFilter, setDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [q, setQ] = useState('');
  const [checkInMemberId, setCheckInMemberId] = useState('');
  const [checkInNotes, setCheckInNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateFilter) params.set('date', dateFilter);
      if (q) params.set('q', q);
      const res = await apiRequest<{ records: AttendanceRecord[] }>(
        `/api/admin/attendance?${params.toString()}`
      );
      setRecords(res.records);
    } catch (err: any) {
      showError(err.message || 'Failed to load attendance.');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, q, showError]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useEffect(() => {
    apiRequest<{ items: MemberRow[] }>('/api/admin/members?status=Active&limit=50')
      .then((r) => setMembers(r.items))
      .catch(() => {});
  }, []);

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!checkInMemberId) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({
          memberId: Number(checkInMemberId),
          notes: checkInNotes,
        }),
      });
      showSuccess('Member checked in.');
      setCheckInMemberId('');
      setCheckInNotes('');
      setDateFilter(new Date().toISOString().slice(0, 10));
      loadAttendance();
    } catch (err: any) {
      showError(err.message || 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckOut(recordId: number) {
    try {
      await apiRequest(`/api/admin/attendance/${recordId}/check-out`, { method: 'POST' });
      showSuccess('Check-out recorded.');
      loadAttendance();
    } catch (err: any) {
      showError(err.message || 'Check-out failed.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Quick Check-In Desk */}
      <form
        onSubmit={handleCheckIn}
        className="p-5 bg-[#191E20] border border-[#2A3134] rounded-xl flex flex-wrap items-end gap-4"
      >
        <div className="flex-1 min-w-[220px]">
          <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
            Member Check-In
          </label>
          <select
            required
            value={checkInMemberId}
            onChange={(e) => setCheckInMemberId(e.target.value)}
            className="w-full px-3 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          >
            <option value="">Select active member...</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({m.member_code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-[#9DA5A8] mb-1.5">
            Session Note (Optional)
          </label>
          <input
            type="text"
            value={checkInNotes}
            onChange={(e) => setCheckInNotes(e.target.value)}
            placeholder="Morning lifting / Conditioning"
            className="w-full px-3 py-2.5 bg-[#101314] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-[#101314] bg-[#C7F36B] rounded-lg hover:bg-[#D5F883] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <LogIn className="w-4 h-4" />
          Check In Now
        </button>
      </form>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-[#9DA5A8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by member name or code..."
              className="w-full pl-9 pr-3.5 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 bg-[#191E20] border border-[#2A3134] rounded-lg text-sm text-[#F2F2EC] focus:outline-none focus:border-[#C7F36B]"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="px-3 py-2 text-xs font-medium text-[#F2F2EC] bg-[#191E20] border border-[#2A3134] rounded-lg hover:border-[#424B4F] cursor-pointer"
            >
              Show All Dates
            </button>
          )}
        </div>
        <span className="text-xs text-[#9DA5A8] font-mono tabular-nums">
          {records.length} attendance entries
        </span>
      </div>

      {/* Attendance Table */}
      <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-[#9DA5A8] border-b border-[#2A3134]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Member</th>
                <th className="py-3.5 px-4 font-medium">Date</th>
                <th className="py-3.5 px-4 font-medium">Check-In</th>
                <th className="py-3.5 px-4 font-medium">Check-Out</th>
                <th className="py-3.5 px-4 font-medium">Notes</th>
                <th className="py-3.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A3134]/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#9DA5A8]">
                    Loading attendance logs...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#9DA5A8]">
                    No attendance records for this filter.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-[#101314]/50">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#F2F2EC]">{r.member_name}</div>
                      <div className="font-mono text-xs text-[#9DA5A8]">{r.member_code}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#C4CBC9] tabular-nums">
                      {formatShortDate(r.attendance_date)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#F2F2EC] tabular-nums">
                      {formatDateTime(r.check_in_at)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                      {r.check_out_at ? (
                        <span className="text-[#C4CBC9]">{formatDateTime(r.check_out_at)}</span>
                      ) : (
                        <span className="text-[#C7F36B] font-semibold">On Floor</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#9DA5A8]">{r.notes || '—'}</td>
                    <td className="py-3.5 px-4 text-right">
                      {!r.check_out_at ? (
                        <button
                          type="button"
                          onClick={() => handleCheckOut(r.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#F2F2EC] bg-[#101314] border border-[#2A3134] rounded-md hover:border-[#424B4F] cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Check Out
                        </button>
                      ) : (
                        <span className="text-xs text-[#7D8689]">Completed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
