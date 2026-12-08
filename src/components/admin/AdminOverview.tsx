import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration, ScriptableContext } from 'chart.js';
import { Receipt } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { apiRequest, formatCurrency, formatDateTime, formatShortDate } from '../../lib/api.ts';
import { ChartCanvas } from '../ui/ChartCanvas.tsx';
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
              if (!chartArea) return '#C7F36B';
              const grad = canvasCtx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              grad.addColorStop(0, '#C7F36B');
              grad.addColorStop(1, '#586E30');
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
            backgroundColor: '#191E20',
            borderColor: '#2A3134',
            borderWidth: 1,
            titleColor: '#F2F2EC',
            bodyColor: '#F2F2EC',
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#9DA5A8', font: { family: 'JetBrains Mono', size: 11 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(255,255,255,0.06)' },
            ticks: { color: '#9DA5A8', font: { family: 'JetBrains Mono', size: 11 } },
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
            backgroundColor: ['#C7F36B', '#87A94A', '#F2F2EC', '#4B5559'],
            borderColor: '#191E20',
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
              color: '#D6DCD9',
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
          <div key={n} className="h-28 bg-[#191E20] border border-[#2A3134] rounded-xl animate-pulse" />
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
                idx === 4 ? 'border-[#C7F36B]/45' : 'border-[#2A3134] hover:border-[#424B4F]'
              }`}
            >
              <button
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="w-full text-left p-5 cursor-pointer"
              >
                <div className="text-xs font-medium text-[#9DA5A8]">{item.label}</div>
                <div
                  className={`font-mono text-3xl font-bold mt-2 tabular-nums ${
                    idx === 4 ? 'text-[#C7F36B]' : 'text-[#F2F2EC]'
                  }`}
                >
                  {item.node}
                </div>
                <div className="text-xs text-[#7E888B] mt-1.5 tabular-nums">{item.sub}</div>
              </button>
            </SpotlightCard>
          </StaggerItem>
        ))}
      </StaggerGrid>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 fg-surface-card border border-[#2A3134] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-xl font-bold uppercase text-[#F2F2EC]">
                Monthly Revenue
              </h2>
              <p className="text-xs text-[#9DA5A8]">Completed payments over the last 6 months</p>
            </div>
            <span className="font-mono text-sm font-semibold text-[#C7F36B] tabular-nums">
              <AnimatedCurrency value={m.yearlyRevenue} currency={currency} /> YTD
            </span>
          </div>
          {revenueChartConfig && <ChartCanvas config={revenueChartConfig} heightClass="h-64" />}
        </div>

        <div className="lg:col-span-4 fg-surface-card border border-[#2A3134] rounded-xl p-6">
          <div className="mb-5">
            <h2 className="font-display text-xl font-bold uppercase text-[#F2F2EC]">
              Active Plans Split
            </h2>
            <p className="text-xs text-[#9DA5A8]">Active subscriptions by tier</p>
          </div>
          {planChartConfig && <ChartCanvas config={planChartConfig} heightClass="h-64" />}
        </div>
      </div>

      {/* Recent Activity Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#2A3134] flex items-center justify-between">
            <h2 className="font-display text-xl font-bold uppercase text-[#F2F2EC]">
              Recent Registrations
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('members')}
              className="text-xs font-semibold text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#9DA5A8] border-b border-[#2A3134]">
                <tr>
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A3134]/70">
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
                    className="hover:bg-[#1F2528]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#F2F2EC]">{r.full_name}</div>
                      <div className="text-xs text-[#9DA5A8] font-mono">{r.member_code}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#D6DCD9]">{r.status}</td>
                    <td className="py-3 px-4 text-right text-xs text-[#9DA5A8] font-mono tabular-nums">
                      {formatShortDate(r.created_at.slice(0, 10))}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-[#191E20] border border-[#2A3134] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#2A3134] flex items-center justify-between">
            <h2 className="font-display text-xl font-bold uppercase text-[#F2F2EC]">
              Recent Payments
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('payments')}
              className="text-xs font-semibold text-[#C7F36B] hover:text-[#D5F883] cursor-pointer"
            >
              View Ledger
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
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
                    className="hover:bg-zinc-900/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">{p.member_name}</div>
                      <div className="text-xs text-zinc-400">{formatDateTime(p.paid_at)}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-300">
                      {p.method} · {p.status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-white tabular-nums">
                      {formatCurrency(p.amount, currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(p.id)}
                        className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white cursor-pointer"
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
