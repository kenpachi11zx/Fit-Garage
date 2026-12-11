import { Suspense, lazy, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Award,
  CalendarCheck,
  Dumbbell,
  Globe,
  Layers,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AuthUser } from '../../types.ts';
import { AdminOverview } from './AdminOverview.tsx';
import { ReceiptModal } from '../ui/ReceiptModal.tsx';
import { MemberAvatar } from '../ui/MemberAvatar.tsx';
import { GymLogo } from '../ui/GymLogo.tsx';
import { FG_EASE } from '../ui/MotionPrimitives.tsx';

const AdminMembers = lazy(() =>
  import('./AdminMembers.tsx').then((m) => ({ default: m.AdminMembers }))
);
const AdminPlans = lazy(() =>
  import('./AdminPlans.tsx').then((m) => ({ default: m.AdminPlans }))
);
const AdminTrainers = lazy(() =>
  import('./AdminTrainers.tsx').then((m) => ({ default: m.AdminTrainers }))
);
const AdminPayments = lazy(() =>
  import('./AdminPayments.tsx').then((m) => ({ default: m.AdminPayments }))
);
const AdminAttendance = lazy(() =>
  import('./AdminAttendance.tsx').then((m) => ({ default: m.AdminAttendance }))
);
const AdminWorkouts = lazy(() =>
  import('./AdminWorkouts.tsx').then((m) => ({ default: m.AdminWorkouts }))
);
const AdminWebsite = lazy(() =>
  import('./AdminWebsite.tsx').then((m) => ({ default: m.AdminWebsite }))
);

type AdminTab =
  | 'overview'
  | 'members'
  | 'plans'
  | 'trainers'
  | 'payments'
  | 'attendance'
  | 'workouts'
  | 'website';

interface AdminDashboardProps {
  user: AuthUser;
  currency: string;
  onLogout: () => void;
  onOpenPublicSite: () => void;
  onWebsiteUpdated: () => void;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'plans', label: 'Memberships', icon: Layers },
  { id: 'trainers', label: 'Trainers', icon: Award },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'workouts', label: 'Workouts', icon: Dumbbell },
  { id: 'website', label: 'Website CMS', icon: Globe },
];

export function AdminDashboard({
  user,
  currency,
  onLogout,
  onOpenPublicSite,
  onWebsiteUpdated,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [receiptPaymentId, setReceiptPaymentId] = useState<number | null>(null);

  const activeLabel = NAV_ITEMS.find((i) => i.id === tab)?.label || 'Overview';

  function selectTab(next: AdminTab) {
    setTab(next);
    setSidebarOpen(false);
  }

  return (
    <div className="min-h-screen bg-[#090909] text-[#F5F5F5] flex relative overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-[#111111] border-r border-[#292929]">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-[#292929]">
          <GymLogo size="md" />
          <span className="font-display text-2xl font-bold uppercase tracking-wider text-[#F5F5F5]">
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
                onClick={() => selectTab(item.id)}
                className={`relative w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  active ? 'text-[#F5F5F5]' : 'text-[#A1A1AA] hover:text-[#F5F5F5] hover:bg-[#171719]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-nav-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 fg-crimson-gradient rounded-lg"
                  />
                )}
                <Icon className="relative z-10 w-4 h-4 shrink-0" />
                <span className="relative z-10 whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#292929] space-y-2">
          <div className="px-3 py-2 flex items-center gap-3">
            <MemberAvatar name={user.fullName} size="sm" />
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#F5F5F5] truncate">{user.fullName}</div>
              <div className="text-xs text-[#A1A1AA] truncate">Administrator · {user.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenPublicSite}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#D4D4D8] hover:text-[#F5F5F5] rounded-lg hover:bg-[#171719] cursor-pointer transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Public Website
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#D4D4D8] hover:text-[#FF252F] rounded-lg hover:bg-[#171719] cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: FG_EASE }}
            className="fixed inset-0 z-50 lg:hidden flex"
          >
            <motion.div
              initial={{ x: -256 }}
              animate={{ x: 0 }}
              exit={{ x: -256 }}
              transition={{ duration: 0.22, ease: FG_EASE }}
              className="w-64 bg-[#111111] border-r border-[#292929] flex flex-col"
            >
              <div className="h-16 px-5 flex items-center justify-between border-b border-[#292929]">
                <div className="flex items-center gap-2.5">
                  <GymLogo size="md" />
                  <span className="font-display text-2xl font-bold uppercase tracking-wider text-[#F5F5F5]">
                    Fit Garage
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[#A1A1AA] hover:text-[#F5F5F5] rounded-lg hover:bg-[#171719] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
                        active ? 'fg-crimson-gradient' : 'text-[#A1A1AA] hover:text-[#F5F5F5]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#292929] space-y-1.5">
                <button
                  type="button"
                  onClick={onOpenPublicSite}
                  className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#D4D4D8] hover:text-[#F5F5F5] rounded-lg hover:bg-[#171719] cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  Public Website
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#FF252F] rounded-lg hover:bg-[#171719] cursor-pointer"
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

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 bg-[#090909]/90 backdrop-blur-md border-b border-[#292929] flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-[#D4D4D8] hover:text-[#F5F5F5] rounded-lg hover:bg-[#171719] shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#A1A1AA] truncate">
              <span>Admin</span>
              <span className="mx-1.5 sm:mx-2">/</span>
              <span className="text-[#F5F5F5] font-semibold">{activeLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPublicSite}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 py-1.5 text-xs font-medium text-[#D4D4D8] bg-[#171719] border border-[#292929] rounded-lg hover:text-[#F5F5F5] hover:border-[#3F3F46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="sm:hidden">Site</span>
            <span className="hidden sm:inline">View Site</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: FG_EASE }}
            >
              <Suspense
                fallback={
                  <div className="py-12 text-center text-sm text-[#A1A1AA]">Loading module...</div>
                }
              >
                {tab === 'overview' && (
                  <AdminOverview
                    currency={currency}
                    onOpenReceipt={setReceiptPaymentId}
                    onNavigateTab={(t) => selectTab(t as AdminTab)}
                  />
                )}
                {tab === 'members' && (
                  <AdminMembers currency={currency} onOpenReceipt={setReceiptPaymentId} />
                )}
                {tab === 'plans' && <AdminPlans currency={currency} />}
                {tab === 'trainers' && <AdminTrainers />}
                {tab === 'payments' && (
                  <AdminPayments currency={currency} onOpenReceipt={setReceiptPaymentId} />
                )}
                {tab === 'attendance' && <AdminAttendance />}
                {tab === 'workouts' && <AdminWorkouts />}
                {tab === 'website' && <AdminWebsite onWebsiteUpdated={onWebsiteUpdated} />}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <ReceiptModal
        paymentId={receiptPaymentId}
        onClose={() => setReceiptPaymentId(null)}
      />
    </div>
  );
}
