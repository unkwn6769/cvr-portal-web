import { useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ApiClientError } from './lib/api';
import {
  fetchLatestAppVersion,
  getCurrentAppVersion,
  isUpdateAvailable,
  type AppVersionInfo,
} from './lib/appUpdate';
import { scheduleScrollResetToTop } from './lib/touchGuard';
import { LoginPage } from './pages/LoginPage';
import { UpdatePage } from './pages/UpdatePage';
import { OverviewPage } from './pages/OverviewPage';
import { AttendancePage } from './pages/AttendancePage';
import { SimulatorPage } from './pages/SimulatorPage';
import { ResultsPage } from './pages/ResultsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AssignmentsPage } from './pages/AssignmentsPage';
import { LibraryPage } from './pages/LibraryPage';
import { ExamsPage } from './pages/ExamsPage';
import { HallTicketsPage } from './pages/HallTicketsPage';
import { TimetablePage } from './pages/TimetablePage';
import { ResourcesPage } from './pages/ResourcesPage';
import { EventsPage } from './pages/EventsPage';
import { CircularsPage } from './pages/CircularsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { FeesPage } from './pages/FeesPage';
import { CertificatesPage } from './pages/CertificatesPage';
import { FormsPage } from './pages/FormsPage';
import { MentorPage } from './pages/MentorPage';
import { LeavePage } from './pages/LeavePage';
import { LateEntriesPage } from './pages/LateEntriesPage';
import { RemedialPage } from './pages/RemedialPage';
import { GrievancesPage } from './pages/GrievancesPage';
import { HostelPage } from './pages/HostelPage';
import { IdCardPage } from './pages/IdCardPage';
import { CalendarPage } from './pages/CalendarPage';
import { SettingsPage } from './pages/SettingsPage';

const UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      // Keep last good rendered data visible during background revalidation or transient 403s
      placeholderData: (previousData: unknown) => previousData,
      retry: (failureCount, error) => {
        // Never double-retry auth, policy-gate, blocked account, or rate-limit errors here
        // (transient 403/network jittered retries are handled once inside live.ts)
        if (error instanceof ApiClientError) {
          if (
            error.status === 401 ||
            error.status === 403 ||
            error.status === 429 ||
            error.code === 'ACCOUNT_BLOCKED'
          ) {
            return false;
          }
        }
        return failureCount < 1;
      },
    },
  },
});

function ScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    const postPaintMs = navigationType === 'POP' || pathname === '/' ? 150 : undefined;
    return scheduleScrollResetToTop(postPaintMs);
  }, [pathname, navigationType]);
  return null;
}

function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const [updateInfo, setUpdateInfo] = useState<AppVersionInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  const checkForUpdates = useCallback(async () => {
    const info = await fetchLatestAppVersion();
    if (!info) return;
    setUpdateInfo(info);
  }, []);

  // Check immediately on launch, on visibilitychange (resume), and every 10 minutes in foreground
  useEffect(() => {
    void checkForUpdates();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates();
      }
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
    };
  }, [checkForUpdates]);

  const currentVersion = getCurrentAppVersion();
  const hasUpdate = updateInfo ? isUpdateAvailable(currentVersion, updateInfo.latestVersion) : false;
  const shouldGate =
    hasUpdate &&
    updateInfo !== null &&
    (updateInfo.forceUpdate || dismissedVersion !== updateInfo.latestVersion);

  useEffect(() => {
    if (shouldGate && location.pathname !== '/update') {
      navigate('/update', { replace: true });
    }
  }, [shouldGate, location.pathname, navigate]);

  // Handle deep-link navigation from Android local notification taps (allowlisted routes only)
  useEffect(() => {
    const allowedRoutes = new Set(['/update', '/notifications']);
    const applyRoute = (raw: string | null | undefined) => {
      const path = typeof raw === 'string' ? raw.trim() : '';
      if (allowedRoutes.has(path) && location.pathname !== path) {
        navigate(path, { replace: false });
      }
    };

    const consumePending = () => {
      const pending = window.CVRNative?.consumePendingNotificationRoute?.();
      if (pending) applyRoute(pending);
    };

    consumePending();

    const onNavigateEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ path?: string }>).detail;
      applyRoute(detail?.path);
    };
    const onVisibilityForRoute = () => {
      if (document.visibilityState === 'visible') {
        consumePending();
      }
    };

    window.addEventListener('cvr-navigate', onNavigateEvent);
    document.addEventListener('visibilitychange', onVisibilityForRoute);
    return () => {
      window.removeEventListener('cvr-navigate', onNavigateEvent);
      document.removeEventListener('visibilitychange', onVisibilityForRoute);
    };
  }, [location.pathname, navigate]);

  const handleDismissOptional = useCallback(() => {
    if (updateInfo) {
      setDismissedVersion(updateInfo.latestVersion);
    }
  }, [updateInfo]);

  return (
    <ErrorBoundary>
      <Routes>
        <Route
          path="/update"
          element={
            <UpdatePage
              updateInfo={updateInfo}
              onUpdateInfo={setUpdateInfo}
              onDismissOptional={handleDismissOptional}
            />
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<ProtectedRoute><OverviewPage /></ProtectedRoute>} />
        <Route path="/attendance" element={<ProtectedRoute><AttendancePage /></ProtectedRoute>} />
        <Route path="/simulator" element={<ProtectedRoute><SimulatorPage /></ProtectedRoute>} />
        <Route path="/results" element={<ProtectedRoute><ResultsPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/assignments" element={<ProtectedRoute><AssignmentsPage /></ProtectedRoute>} />
        <Route path="/library" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
        <Route path="/exams" element={<ProtectedRoute><ExamsPage /></ProtectedRoute>} />
        <Route path="/hall-tickets" element={<ProtectedRoute><HallTicketsPage /></ProtectedRoute>} />
        <Route path="/timetable" element={<ProtectedRoute><TimetablePage /></ProtectedRoute>} />
        <Route path="/resources" element={<ProtectedRoute><ResourcesPage /></ProtectedRoute>} />
        <Route path="/events" element={<ProtectedRoute><EventsPage /></ProtectedRoute>} />
        <Route path="/circulars" element={<ProtectedRoute><CircularsPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
        <Route path="/fees" element={<ProtectedRoute><FeesPage /></ProtectedRoute>} />
        <Route path="/certificates" element={<ProtectedRoute><CertificatesPage /></ProtectedRoute>} />
        <Route path="/forms" element={<ProtectedRoute><FormsPage /></ProtectedRoute>} />
        <Route path="/services" element={<Navigate to="/fees" replace />} />
        <Route path="/mentor" element={<ProtectedRoute><MentorPage /></ProtectedRoute>} />
        <Route path="/leave" element={<ProtectedRoute><LeavePage /></ProtectedRoute>} />
        <Route path="/late-entries" element={<ProtectedRoute><LateEntriesPage /></ProtectedRoute>} />
        <Route path="/remedial" element={<ProtectedRoute><RemedialPage /></ProtectedRoute>} />
        <Route path="/grievances" element={<ProtectedRoute><GrievancesPage /></ProtectedRoute>} />
        <Route path="/hostel" element={<ProtectedRoute><HostelPage /></ProtectedRoute>} />
        <Route path="/id-card" element={<ProtectedRoute><IdCardPage /></ProtectedRoute>} />
        <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <ScrollToTop />
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
export default App;
