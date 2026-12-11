import React, { useCallback, useEffect, useState } from 'react';
import { LogIn, LogOut, Search } from 'lucide-react';
import type { AttendanceRecord, MemberRow } from '../../types.ts';
import { apiRequest, formatDateTime, formatShortDate } from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';
import { MemberAvatar } from '../ui/MemberAvatar.tsx';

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
    apiRequest<{ items: MemberRow[] }>('/api/admin/members?limit=200')
      .then((r) => setMembers(r.items.filter((m) => m.status === 'Active' || m.status === 'Offline')))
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
        className="p-4 sm:p-5 bg-[#171719] border border-[#292929] rounded-xl flex flex-col lg:flex-row lg:items-end gap-3 sm:gap-4"
      >
        <div className="flex-1 min-w-0">
          <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Member Check-In
          </label>
          <select
            required
            value={checkInMemberId}
            onChange={(e) => setCheckInMemberId(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
          >
            <option value="">Select member...</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({m.member_code}){m.status === 'Offline' ? ' — Offline' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-0">
          <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
            Session Note (Optional)
          </label>
          <input
            type="text"
            value={checkInNotes}
            onChange={(e) => setCheckInNotes(e.target.value)}
            placeholder="Morning lifting / Conditioning"
            className="w-full min-h-[44px] px-3 py-2.5 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full lg:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <LogIn className="w-4 h-4" />
          Check In Now
        </button>
      </form>

      {/* Filter Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
          <div className="relative w-full sm:min-w-[220px] sm:w-auto">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by member name or code..."
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 bg-[#171719] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="min-h-[44px] px-3 py-2 text-xs font-medium text-[#F5F5F5] bg-[#171719] border border-[#292929] rounded-lg hover:border-[#3F3F46] whitespace-nowrap cursor-pointer"
              >
                All Dates
              </button>
            )}
          </div>
        </div>
        <span className="text-xs text-[#A1A1AA] font-mono tabular-nums">
          {records.length} attendance entries
        </span>
      </div>

      {/* Attendance Log (Mobile Cards + Desktop Table) */}
      <div className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
        <div className="md:hidden divide-y divide-[#292929]/70">
          {loading ? (
            <div className="py-10 text-center text-sm text-[#A1A1AA]">
              Loading attendance logs...
            </div>
          ) : records.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#A1A1AA]">
              No attendance records for this filter.
            </div>
          ) : (
            records.map((r) => (
              <div key={r.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar
                      name={r.member_name || ''}
                      photoUrl={r.member_photo_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-[#F5F5F5] truncate">
                        {r.member_name}
                      </div>
                      <div className="font-mono text-xs text-[#A1A1AA]">
                        {r.member_code} · {formatShortDate(r.attendance_date)}
                      </div>
                    </div>
                  </div>
                  {!r.check_out_at ? (
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[#E50914]/15 text-[#E50914] border border-[#E50914]/30 shrink-0">
                      On Floor
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-[#090909] text-[#A1A1AA] border border-[#292929] shrink-0">
                      Completed
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#292929]/60">
                  <div>
                    <div className="text-[#71717A]">Check-In</div>
                    <div className="font-mono text-[#F5F5F5] tabular-nums mt-0.5">
                      {formatDateTime(r.check_in_at)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#71717A]">Check-Out</div>
                    <div className="font-mono text-[#D4D4D8] tabular-nums mt-0.5">
                      {r.check_out_at ? formatDateTime(r.check_out_at) : 'Still active'}
                    </div>
                  </div>
                </div>

                {r.notes && (
                  <div className="text-xs text-[#A1A1AA]">Note: {r.notes}</div>
                )}

                {!r.check_out_at && (
                  <button
                    type="button"
                    onClick={() => handleCheckOut(r.id)}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-lg hover:border-[#3F3F46] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Check Out
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
              <tr>
                <th className="py-3.5 px-4 font-medium">Member</th>
                <th className="py-3.5 px-4 font-medium">Date</th>
                <th className="py-3.5 px-4 font-medium">Check-In</th>
                <th className="py-3.5 px-4 font-medium">Check-Out</th>
                <th className="py-3.5 px-4 font-medium">Notes</th>
                <th className="py-3.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#292929]/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#A1A1AA]">
                    Loading attendance logs...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#A1A1AA]">
                    No attendance records for this filter.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-[#090909]/50">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          name={r.member_name || ''}
                          photoUrl={r.member_photo_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F5F5F5] truncate">{r.member_name}</div>
                          <div className="font-mono text-xs text-[#A1A1AA]">{r.member_code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#D4D4D8] tabular-nums">
                      {formatShortDate(r.attendance_date)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#F5F5F5] tabular-nums">
                      {formatDateTime(r.check_in_at)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                      {r.check_out_at ? (
                        <span className="text-[#D4D4D8]">{formatDateTime(r.check_out_at)}</span>
                      ) : (
                        <span className="text-[#E50914] font-semibold">On Floor</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#A1A1AA]">{r.notes || '—'}</td>
                    <td className="py-3.5 px-4 text-right">
                      {!r.check_out_at ? (
                        <button
                          type="button"
                          onClick={() => handleCheckOut(r.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#F5F5F5] bg-[#090909] border border-[#292929] rounded-md hover:border-[#3F3F46] cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Check Out
                        </button>
                      ) : (
                        <span className="text-xs text-[#71717A]">Completed</span>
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
