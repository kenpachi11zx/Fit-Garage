import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration, ScriptableContext } from 'chart.js';
import { Receipt } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { apiRequest, formatCurrency, formatDateTime, formatShortDate } from '../../lib/api.ts';
import { ChartCanvas } from '../ui/ChartCanvas.tsx';
import { MemberAvatar } from '../ui/MemberAvatar.tsx';
import {
  AnimatedCurrency,
  AnimatedNumber,
  FG_EASE,
  SpotlightCard,
  StaggerGrid,
  StaggerItem,
} from '../ui/MotionPrimitives.tsx';

interface AdminOverviewProps {
  currency: string;
  onOpenReceipt: (paymentId: number) => void;
  onNavigateTab: (tab: string) => void;
}

export function AdminOverview({ currency, onOpenReceipt, onNavigateTab }: AdminOverviewProps) {
  const prefersReduced = useReducedMotion();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest('/api/admin/dashboard')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  const revenueChartConfig = useMemo<ChartConfiguration | null>(() => {
    if (!data?.revenueByMonth) return null;
    return {
      type: 'bar',
      data: {
        labels: data.revenueByMonth.map((m: any) => m.label),
        datasets: [
          {
            label: `Revenue (${currency})`,
            data: data.revenueByMonth.map((m: any) => m.total),
            backgroundColor: (ctx: ScriptableContext<'bar'>) => {
              const chart = ctx.chart;
              const { ctx: canvasCtx, chartArea } = chart;
              if (!chartArea) return '#E50914';
              const grad = canvasCtx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              grad.addColorStop(0, '#E50914');
              grad.addColorStop(1, '#A8000B');
              return grad;
            },
            borderRadius: 6,
            maxBarThickness: 42,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#171719',
            borderColor: '#292929',
            borderWidth: 1,
            titleColor: '#F5F5F5',
            bodyColor: '#F5F5F5',
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#A1A1AA', font: { family: 'JetBrains Mono', size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(255,255,255,0.06)' },
            ticks: { color: '#A1A1AA', font: { family: 'JetBrains Mono', size: 11 } },
          },
        },
      },
    };
  }, [data, currency]);

  const planChartConfig = useMemo<ChartConfiguration | null>(() => {
    if (!data?.membershipByPlan) return null;
    const rows = data.membershipByPlan as Array<{ plan_name: string; active_count: number }>;
    return {
      type: 'doughnut',
      data: {
        labels: rows.map((r) => r.plan_name),
        datasets: [
          {
            data: rows.map((r) => r.active_count),
            backgroundColor: ['#E50914', '#A8000B', '#F5F5F5', '#71717A'],
            borderColor: '#171719',
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#D4D4D8',
              padding: 14,
              font: { family: 'Inter', size: 12 },
            },
          },
        },
      },
    };
  }, [data]);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="h-28 bg-[#171719] border border-[#292929] rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  const m = data.metrics;
  const kpis = [
    {
      label: 'Total Members',
      node: <AnimatedNumber value={m.totalMembers} />,
      sub: 'Registered member profiles',
      tab: 'members',
    },
    {
      label: 'Active Memberships',
      node: <AnimatedNumber value={m.activeMemberships} />,
      sub: 'Current valid plans',
      tab: 'plans',
    },
    {
      label: 'Expired Memberships',
      node: <AnimatedNumber value={m.expiredMemberships} />,
      sub: 'Require renewal follow-up',
      tab: 'plans',
    },
    {
      label: 'Total Trainers',
      node: <AnimatedNumber value={m.totalTrainers} />,
      sub: 'Active coaching roster',
      tab: 'trainers',
    },
    {
      label: 'Monthly Revenue',
      node: <AnimatedCurrency value={m.monthlyRevenue} currency={currency} />,
      sub: `Yearly: ${formatCurrency(m.yearlyRevenue, currency)}`,
      tab: 'payments',
    },
    {
      label: "Today's Attendance",
      node: <AnimatedNumber value={m.todayAttendance} />,
      sub: `${m.currentlyCheckedIn} currently on floor`,
      tab: 'attendance',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4" stagger={0.04}>
        {kpis.map((item, idx) => (
          <StaggerItem key={item.label}>
            <SpotlightCard
              featured={idx === 4}
              className={`border rounded-xl transition-colors ${
                idx === 4 ? 'border-[#E50914]/50' : 'border-[#292929] hover:border-[#3F3F46]'
              }`}
            >
              <button
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="w-full text-left p-5 cursor-pointer"
              >
                <div className="text-xs font-medium text-[#A1A1AA]">{item.label}</div>
                <div
                  className={`font-mono text-3xl font-bold mt-2 tabular-nums ${
                    idx === 4 ? 'text-[#E50914]' : 'text-[#F5F5F5]'
                  }`}
                >
                  {item.node}
                </div>
                <div className="text-xs text-[#71717A] mt-1.5 tabular-nums">{item.sub}</div>
              </button>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </StaggerGrid>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <div className="lg:col-span-8 fg-surface-card border border-[#292929] rounded-xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 sm:mb-5">
            <div>
              <h2 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
                Monthly Revenue
              </h2>
              <p className="text-xs text-[#A1A1AA]">Completed payments over the last 6 months</p>
            </div>
            <span className="font-mono text-sm font-semibold text-[#E50914] tabular-nums">
              <AnimatedCurrency value={m.yearlyRevenue} currency={currency} /> YTD
            </span>
          </div>
          {revenueChartConfig && <ChartCanvas config={revenueChartConfig} heightClass="h-56 sm:h-64" />}
        </div>

        <div className="lg:col-span-4 fg-surface-card border border-[#292929] rounded-xl p-4 sm:p-6">
          <div className="mb-4 sm:mb-5">
            <h2 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
              Active Plans Split
            </h2>
            <p className="text-xs text-[#A1A1AA]">Active subscriptions by tier</p>
          </div>
          {planChartConfig && <ChartCanvas config={planChartConfig} heightClass="h-56 sm:h-64" />}
        </div>
      </div>

      {/* Recent Activity Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <div className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#292929] flex items-center justify-between">
            <h2 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
              Recent Registrations
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('members')}
              className="text-xs font-semibold text-[#E50914] hover:text-[#FF252F] py-1 cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="sm:hidden divide-y divide-[#292929]/70">
            {data.recentRegistrations.map((r: any) => (
              <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MemberAvatar name={r.full_name} photoUrl={r.photo_url} size="sm" />
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[#F5F5F5] truncate">{r.full_name}</div>
                    <div className="text-xs text-[#A1A1AA] font-mono">{r.member_code}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-medium text-[#D4D4D8]">{r.status}</div>
                  <div className="text-[11px] text-[#A1A1AA] font-mono tabular-nums mt-0.5">
                    {formatShortDate(r.created_at.slice(0, 10))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
                <tr>
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]/70">
                {data.recentRegistrations.map((r: any, idx: number) => (
                  <motion.tr
                    key={r.id}
                    initial={prefersReduced ? false : { opacity: 0.01, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.24,
                      delay: Math.min(idx * 0.035, 0.25),
                      ease: FG_EASE,
                    }}
                    className="hover:bg-[#1C1C1F]/70 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar name={r.full_name} photoUrl={r.photo_url} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F5F5F5] truncate">{r.full_name}</div>
                          <div className="text-xs text-[#A1A1AA] font-mono">{r.member_code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#D4D4D8]">{r.status}</td>
                    <td className="py-3 px-4 text-right text-xs text-[#A1A1AA] font-mono tabular-nums">
                      {formatShortDate(r.created_at.slice(0, 10))}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#292929] flex items-center justify-between">
            <h2 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
              Recent Payments
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('payments')}
              className="text-xs font-semibold text-[#E50914] hover:text-[#FF252F] py-1 cursor-pointer"
            >
              View Ledger
            </button>
          </div>

          <div className="sm:hidden divide-y divide-[#292929]/70">
            {data.recentPayments.map((p: any) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MemberAvatar
                    name={p.member_name}
                    photoUrl={p.member_photo_url}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[#F5F5F5] truncate">{p.member_name}</div>
                    <div className="text-[11px] text-[#A1A1AA] mt-0.5">
                      {p.method} · {p.status}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <div className="font-mono text-sm font-semibold text-[#F5F5F5] tabular-nums">
                    {formatCurrency(p.amount, currency)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(p.id)}
                    className="inline-flex items-center gap-1 text-xs text-[#E50914] font-medium cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Receipt
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
                <tr>
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]/70">
                {data.recentPayments.map((p: any, idx: number) => (
                  <motion.tr
                    key={p.id}
                    initial={prefersReduced ? false : { opacity: 0.01, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.24,
                      delay: Math.min(idx * 0.035, 0.25),
                      ease: FG_EASE,
                    }}
                    className="hover:bg-[#1C1C1F]/70 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          name={p.member_name}
                          photoUrl={p.member_photo_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F5F5F5] truncate">{p.member_name}</div>
                          <div className="text-xs text-[#A1A1AA]">{formatDateTime(p.paid_at)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#D4D4D8]">
                      {p.method} · {p.status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-[#F5F5F5] tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(p.id)}
                        className="inline-flex items-center gap-1 text-xs text-[#D4D4D8] hover:text-[#E50914] cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        View
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
