import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type { AuthUser, PublicHomeData } from './types.ts';
import { apiRequest, setApiToken } from './lib/api.ts';
import { ToastProvider } from './components/ToastContext.tsx';
import { PublicSite, type PublicPage } from './components/public/PublicSite.tsx';
import { FG_EASE } from './components/ui/MotionPrimitives.tsx';

const AuthPages = lazy(() =>
  import('./components/auth/AuthPages.tsx').then((m) => ({ default: m.AuthPages }))
);
const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard }))
);
const MemberDashboard = lazy(() =>
  import('./components/member/MemberDashboard.tsx').then((m) => ({ default: m.MemberDashboard }))
);

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[#090909] flex items-center justify-center px-6">
      <div className="text-sm text-[#A1A1AA]">Loading Fit Garage...</div>
    </div>
  );
}

type AppRoute = PublicPage | 'login' | 'register' | 'dashboard';

function FitGarageApp() {
  const [initialInviteCode, setInitialInviteCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase() || '';
  });
  const [route, setRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('code')?.trim()) {
      return 'register';
    }
    return 'home';
  });
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [homeData, setHomeData] = useState<PublicHomeData | null>(null);
  const [loadingHome, setLoadingHome] = useState(true);

  const loadPublicHome = useCallback(async () => {
    setLoadingHome(true);
    try {
      const res = await apiRequest<PublicHomeData>('/api/public/home');
      setHomeData(res);
    } catch {
      // handled gracefully by PublicSite
    } finally {
      setLoadingHome(false);
    }
  }, []);

  useEffect(() => {
    loadPublicHome();
  }, [loadPublicHome]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.has('code')) {
      const code = params.get('code')?.trim().toUpperCase() || '';
      if (code) {
        setInitialInviteCode(code);
        setRoute('register');
      }
      params.delete('code');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  function handleLogout() {
    setApiToken(null);
    setAuthUser(null);
    setRoute('home');
  }

  function handleAuthenticated(user: AuthUser) {
    setAuthUser(user);
    setRoute('dashboard');
  }

  function handleSelectPlanForJoin(_planId: number) {
    if (authUser?.role === 'Member') {
      setRoute('dashboard');
    } else {
      setRoute('register');
    }
  }

  const currency = homeData?.settings?.currency_symbol || '₹';

  const viewKey =
    route === 'dashboard' && authUser
      ? `dashboard-${authUser.role}`
      : route === 'login' || route === 'register'
      ? `auth-${route}`
      : 'public';

  return (
    <AnimatePresence mode="wait">
      {route === 'dashboard' && authUser ? (
        <motion.div
          key={viewKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: FG_EASE }}
        >
          <Suspense fallback={<RouteFallback />}>
            {authUser.role === 'Admin' ? (
              <AdminDashboard
                user={authUser}
                currency={currency}
                onLogout={handleLogout}
                onOpenPublicSite={() => setRoute('home')}
                onWebsiteUpdated={loadPublicHome}
              />
            ) : (
              <MemberDashboard
                user={authUser}
                currency={currency}
                onLogout={handleLogout}
                onOpenPublicSite={() => setRoute('home')}
                onUserUpdated={(fullName) =>
                  setAuthUser((prev) => (prev ? { ...prev, fullName } : prev))
                }
              />
            )}
          </Suspense>
        </motion.div>
      ) : route === 'login' || route === 'register' ? (
        <motion.div
          key={viewKey}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: FG_EASE }}
        >
          <Suspense fallback={<RouteFallback />}>
            <AuthPages
              mode={route}
              initialInviteCode={initialInviteCode}
              onSwitchMode={(m) => setRoute(m)}
              onAuthenticated={handleAuthenticated}
            />
          </Suspense>
        </motion.div>
      ) : (
        <div key="public">
          <PublicSite
            page={route === 'dashboard' ? 'home' : route}
            data={homeData}
            loading={loadingHome}
            authUser={authUser}
            onNavigate={(target) => setRoute(target)}
            onSelectPlanForJoin={handleSelectPlanForJoin}
          />
        </div>
      )}
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <FitGarageApp />
      </ToastProvider>
    </MotionConfig>
  );
}
