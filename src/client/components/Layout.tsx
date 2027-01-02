import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  FileText,
  GraduationCap,
  Home,
  IndianRupee,
  LayoutGrid,
  LogOut,
  MessageCircle,
  MessageSquareWarning,
  RefreshCw,
  Settings,
  ShieldCheck,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setManualRefreshActive } from '../lib/api/live';
import { scheduleScrollResetToTop } from '../lib/touchGuard';
import { classNames } from '../lib/utils';

const DESKTOP_NAV = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/simulator', label: 'Bunk Simulator', icon: GraduationCap },
  { to: '/timetable', label: 'Timetable', icon: Calendar },
  { to: '/results', label: 'Results', icon: GraduationCap },
  { to: '/assignments', label: 'Assignments', icon: FileText },
  { to: '/exams', label: 'Exams', icon: CalendarDays },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/resources', label: 'Course Files & PYQs', icon: LayoutGrid },
  { to: '/fees', label: 'Fees', icon: IndianRupee },
  { to: '/events', label: 'Events', icon: LayoutGrid },
  { to: '/circulars', label: 'Circulars', icon: FileText },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/mentor', label: 'Mentor', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/attendance': 'Attendance',
  '/simulator': 'Bunk Simulator',
  '/results': 'Results',
  '/profile': 'Student Profile',
  '/assignments': 'Assignments',
  '/library': 'Library',
  '/exams': 'Exam Timetable',
  '/hall-tickets': 'Hall Tickets',
  '/timetable': 'Timetable',
  '/resources': 'Resources',
  '/events': 'Events',
  '/circulars': 'Circulars',
  '/notifications': 'Notifications',
  '/fees': 'Fees',
  '/certificates': 'Certificates',
  '/forms': 'Forms & Applications',
  '/mentor': 'Mentor',
  '/leave': 'Leave Requests',
  '/late-entries': 'Late Entries',
  '/remedial': 'Remedial',
  '/grievances': 'Grievances',
  '/hostel': 'Hostel',
  '/id-card': 'ID Card',
  '/calendar': 'Academic Calendar',
  '/settings': 'Settings & Diagnostics',
};

const PARENT_ROUTES: Record<string, string> = {
  '/simulator': '/attendance',
  '/attendance': '/',
  '/results': '/',
  '/profile': '/',
  '/assignments': '/',
  '/library': '/',
  '/exams': '/',
  '/hall-tickets': '/',
  '/timetable': '/',
  '/resources': '/',
  '/events': '/',
  '/circulars': '/',
  '/notifications': '/',
  '/fees': '/',
  '/certificates': '/',
  '/forms': '/',
  '/mentor': '/',
  '/leave': '/',
  '/late-entries': '/',
  '/remedial': '/',
  '/grievances': '/',
  '/hostel': '/',
  '/id-card': '/',
  '/calendar': '/',
  '/settings': '/',
};

function AvatarCircle({
  roll,
  name,
  initials,
  isDemo,
}: {
  roll: string;
  name: string;
  initials: string;
  isDemo: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [roll]);

  if (!isDemo && roll && !failed) {
    return (
      <img
        src={`/api/profile/photo?roll=${encodeURIComponent(roll)}`}
        alt={name}
        onError={() => setFailed(true)}
        className="h-8 w-8 rounded-full object-cover border border-[#E6EBF2] bg-[#05245F] shrink-0"
      />
    );
  }

  return (
    <span className="h-8 w-8 rounded-full bg-[#05245F] text-white text-xs font-bold flex items-center justify-center shrink-0">
      {initials}
    </span>
  );
}

export function BrandLogo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-20 w-20' : 'h-10 w-10';
  return (
    <img
      src={failed ? '/cvr-logo.svg' : '/assets/cvr-logo.png'}
      onError={() => setFailed(true)}
      alt="CVR College of Engineering"
      className={classNames(dim, 'object-contain rounded-full shrink-0')}
    />
  );
}

export function CampusBackground() {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <img
        src="/assets/campus-bg.jpg"
        alt=""
        aria-hidden="true"
        onError={() => setFailed(true)}
        className="absolute inset-x-0 bottom-0 w-full h-[55vh] object-cover object-bottom opacity-[0.12] dark:opacity-[0.06]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[var(--cvr-bg-top)] via-[var(--cvr-bg-top)]/80 to-transparent" />
    </div>
  );
}

function isTouchInsideBlockedContainer(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body) {
    if (el.getAttribute('role') === 'dialog') return true;
    if (el.tagName === 'CANVAS') return true;
    const cls = el.className;
    if (typeof cls === 'string' && (cls.includes('overflow-x-auto') || cls.includes('grid-cols-7'))) {
      return true;
    }
    const style = window.getComputedStyle(el);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 4
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

const REFRESH_QUERY_KEYS = [
  ['profile'],
  ['attendance-overview'],
  ['attendance-semester'],
  ['attendance-daily'],
  ['attendance-day'],
  ['attendance-course'],
  ['semester-results'],
  ['results-mid'],
  ['backlogs'],
  ['timetable'],
  ['notifications'],
  ['fees'],
  ['fee-lock'],
];

export function Layout({ children }: { children: ReactNode }) {
  const { repo, isDemo, exitDemo, activeWard, wards, activeRoll, setActiveRoll, signOut } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshToast, setRefreshToast] = useState<string | null>(null);
  const refreshingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const isHome = location.pathname === '/';
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Portal';
  const parentPath = PARENT_ROUTES[location.pathname] || '/';
  const repoUrl = import.meta.env.VITE_REPO_URL || '';

  const showRefreshToast = useCallback((message: string) => {
    setRefreshToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setRefreshToast(null), 4000);
  }, []);

  // Reset scroll to top on route change so <main data-scroll-container> never retains prior scrollTop
  useEffect(() => {
    return scheduleScrollResetToTop(150);
  }, [location.pathname]);

  // Automatically hide floating quick-action button & block native SwipeRefreshLayout when any dialog is open
  useEffect(() => {
    const check = () => {
      const open = Boolean(document.querySelector('[role="dialog"]'));
      setModalOpen(open);
      window.CVRNative?.setRefreshBlocked?.(open);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Block Android native SwipeRefreshLayout when touching inside horizontal scrollers, calendar grids, or PDF canvas
  useEffect(() => {
    if (!window.CVRNative?.setRefreshBlocked) return;
    let blockedForTouch = false;

    const onTouchStart = (e: TouchEvent) => {
      if (isTouchInsideBlockedContainer(e.target)) {
        blockedForTouch = true;
        window.CVRNative?.setRefreshBlocked?.(true);
      }
    };

    const restore = () => {
      if (!blockedForTouch) return;
      blockedForTouch = false;
      window.CVRNative?.setRefreshBlocked?.(modalOpen);
    };

    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    window.addEventListener('touchend', restore, { capture: true, passive: true });
    window.addEventListener('touchcancel', restore, { capture: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart, { capture: true });
      window.removeEventListener('touchend', restore, { capture: true });
      window.removeEventListener('touchcancel', restore, { capture: true });
    };
  }, [modalOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const performGlobalRefresh = useCallback(async () => {
    if (refreshingRef.current) {
      window.CVRNative?.onRefreshComplete?.();
      return;
    }
    refreshingRef.current = true;
    setManualRefreshActive(true);
    setIsRefreshing(true);

    const safetyTimer = window.setTimeout(() => {
      setManualRefreshActive(false);
      refreshingRef.current = false;
      setIsRefreshing(false);
      window.CVRNative?.onRefreshComplete?.();
    }, 8000);

    try {
      const refreshWork = Promise.allSettled(
        REFRESH_QUERY_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey, refetchType: 'active' })
        )
      );
      // Dismiss spinner promptly (~1.3s grace window) without blocking on slow background queries
      const graceWindow = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 1300);
      });
      await Promise.race([refreshWork, graceWindow]);

      const anyActiveError = queryClient
        .getQueryCache()
        .getAll()
        .some((q) => q.isActive() && q.state.status === 'error');
      if (anyActiveError) {
        showRefreshToast('Some items could not refresh right now. Showing last saved data.');
      }
    } catch {
      showRefreshToast('Refresh failed. Showing last saved data.');
    } finally {
      window.clearTimeout(safetyTimer);
      setManualRefreshActive(false);
      refreshingRef.current = false;
      setIsRefreshing(false);
      setPullDistance(0);
      window.CVRNative?.onRefreshComplete?.();
    }
  }, [queryClient, showRefreshToast]);

  // Listen for Android SwipeRefreshLayout or programmatic cvr-pull-refresh events
  useEffect(() => {
    const handler = () => {
      void performGlobalRefresh();
    };
    window.addEventListener('cvr-pull-refresh', handler);
    return () => window.removeEventListener('cvr-pull-refresh', handler);
  }, [performGlobalRefresh]);

  // Guarded web / PWA touch pull-to-refresh (skipped inside Android native WebView where SwipeRefreshLayout runs)
  useEffect(() => {
    if (window.CVRNative?.setRefreshBlocked) return;
    let startY: number | null = null;
    let pulling = false;
    let latestPull = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (modalOpen || refreshingRef.current || window.scrollY > 0) {
        startY = null;
        return;
      }
      if (isTouchInsideBlockedContainer(e.target)) {
        startY = null;
        return;
      }
      startY = e.touches[0]?.clientY ?? null;
      pulling = false;
      latestPull = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startY === null || window.scrollY > 0 || modalOpen) return;
      const dy = (e.touches[0]?.clientY ?? startY) - startY;
      if (dy > 12) {
        pulling = true;
        latestPull = Math.min(84, Math.round(dy * 0.5));
        setPullDistance(latestPull);
      } else {
        pulling = false;
        latestPull = 0;
        setPullDistance(0);
      }
    };

    const onTouchEnd = () => {
      if (pulling && latestPull >= 56) {
        void performGlobalRefresh();
      } else {
        setPullDistance(0);
      }
      startY = null;
      pulling = false;
      latestPull = 0;
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [modalOpen, performGlobalRefresh]);

  // Close menus on Android hardware back button before navigating away
  useEffect(() => {
    const onBack = (e: Event) => {
      if (e.defaultPrevented) return;
      if (menuOpen) {
        e.preventDefault();
        setMenuOpen(false);
      } else if (chatOpen) {
        e.preventDefault();
        setChatOpen(false);
      }
    };
    window.addEventListener('cvr-android-back', onBack);
    return () => window.removeEventListener('cvr-android-back', onBack);
  }, [menuOpen, chatOpen]);

  const notificationsQ = useQuery({
    queryKey: ['notifications'],
    queryFn: () => repo.getNotifications(50),
    staleTime: 60 * 1000,
  });

  const unreadCount = (notificationsQ.data || []).filter((n) => !n.read).length;
  const displayName = activeWard?.student_name || 'Student';
  const initials = displayName.trim().charAt(0).toUpperCase() || 'S';

  const handleBack = () => {
    setMenuOpen(false);
    setChatOpen(false);
    navigate(parentPath, { replace: true });
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex relative text-[#111827] dark:text-slate-100">
      <CampusBackground />

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 border-r border-[#E6EBF2] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <Link to="/" className="flex items-center gap-3 px-5 py-4 border-b border-[#E3E8F0] dark:border-slate-800">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="font-brand text-base font-bold leading-none text-[#05245F] dark:text-white tracking-wide">
              CVR
            </p>
            <p className="text-[11px] text-[#5B6475] dark:text-slate-400 leading-tight mt-0.5 truncate">
              College of Engineering
            </p>
          </div>
        </Link>

        {wards.length > 1 && (
          <div className="px-4 py-3 border-b border-[#E3E8F0] dark:border-slate-800">
            <label className="block text-[11px] font-semibold text-[#5B6475] mb-1">
              Active Ward
            </label>
            <select
              value={activeRoll}
              onChange={(e) => setActiveRoll(e.target.value)}
              className="w-full rounded-xl border border-[#DCE8FA] bg-[#E8EEF9] px-2.5 py-1.5 text-xs font-semibold text-[#05245F]"
            >
              {wards.map((w) => (
                <option key={w.roll_number} value={w.roll_number}>
                  {w.student_name} ({w.roll_number})
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  classNames(
                    'flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#E8EEF9] text-[#05245F] font-semibold dark:bg-sky-950/60 dark:text-sky-300'
                      : 'text-[#5B6475] hover:bg-[#F5F7FB] dark:text-slate-400 dark:hover:bg-slate-800'
                  )
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="h-5 min-w-5 px-1.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#E3E8F0] dark:border-slate-800 p-3 flex items-center justify-between">
          <Link to="/profile" className="flex items-center gap-2 min-w-0">
            <AvatarCircle roll={activeRoll} name={displayName} initials={initials} isDemo={isDemo} />
            <span className="text-xs font-semibold truncate text-[#111827] dark:text-white">
              {activeWard?.roll_number || 'Profile'}
            </span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-[#B42318] hover:bg-[#FDECEA] cursor-pointer"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0 relative z-10">
        {/* Slim Demo Banner */}
        {isDemo && !demoBannerDismissed && (
          <div className="bg-[#FFF1D6] border-b border-[#F3D9A4] px-4 py-1.5 text-xs text-[#7A5A00] flex items-center justify-between gap-2">
            <span className="font-medium truncate">
              Previewing Demo Account — synthetic sample data only.
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  exitDemo();
                  navigate('/login');
                }}
                className="font-bold underline cursor-pointer"
              >
                Exit Demo
              </button>
              <button
                type="button"
                onClick={() => setDemoBannerDismissed(true)}
                className="p-0.5 cursor-pointer"
                aria-label="Dismiss demo banner"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Sticky White Top Bar with safe-area top inset */}
        <header
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
          className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-[#E6EBF2] dark:border-slate-800"
        >
          <div className="flex items-center justify-between gap-2 px-3 sm:px-6 h-14">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {isHome ? (
                <div className="flex items-center gap-2.5 lg:hidden min-w-0">
                  <BrandLogo size="sm" />
                  <div className="leading-tight min-w-0">
                    <p className="font-brand text-sm font-bold text-[#05245F] dark:text-white tracking-wide">
                      CVR
                    </p>
                    <p className="text-[10px] text-[#5B6475] dark:text-slate-400 truncate">
                      College of Engineering
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1 text-[#05245F] dark:text-white font-semibold text-sm cursor-pointer min-w-0 max-w-full"
                >
                  <ChevronLeft className="h-5 w-5 shrink-0" />
                  <span className="truncate">{pageTitle}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <Link
                to="/hall-tickets"
                className="inline-flex items-center gap-1 rounded-full bg-[#E8A400] hover:bg-[#d69600] text-white px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold shadow-xs"
              >
                <Ticket className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Hall Ticket</span>
                <span className="hidden min-[380px]:inline sm:hidden">Ticket</span>
              </Link>

              <Link
                to="/notifications"
                className="relative p-1.5 rounded-full text-[#05245F] dark:text-slate-200 hover:bg-[#E8EEF9]"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4.5 min-w-4.5 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1 cursor-pointer"
                  aria-label="Account menu"
                >
                  <AvatarCircle roll={activeRoll} name={displayName} initials={initials} isDemo={isDemo} />
                  <ChevronDown className="h-3.5 w-3.5 text-[#5B6475]" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-52 cvr-card p-1.5 z-50 text-sm">
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[#F5F7FB] dark:hover:bg-slate-800"
                    >
                      <User className="h-4 w-4 text-[#05245F]" /> Profile
                    </Link>
                    {wards.length > 1 && (
                      <div className="px-3 py-1.5 border-y border-[#E3E8F0] my-1">
                        <p className="text-[10px] font-semibold text-[#8A94A6] uppercase mb-1">Switch Ward</p>
                        {wards.map((w) => (
                          <button
                            key={w.roll_number}
                            type="button"
                            onClick={() => {
                              setActiveRoll(w.roll_number);
                              setMenuOpen(false);
                            }}
                            className={classNames(
                              'w-full text-left rounded-lg px-2 py-1 text-xs cursor-pointer',
                              w.roll_number === activeRoll
                                ? 'bg-[#E8EEF9] text-[#05245F] font-semibold'
                                : 'hover:bg-[#F5F7FB]'
                            )}
                          >
                            {w.student_name}
                          </button>
                        ))}
                      </div>
                    )}
                    <Link
                      to="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[#F5F7FB] dark:hover:bg-slate-800"
                    >
                      <Settings className="h-4 w-4 text-[#05245F]" /> Settings &amp; Diagnostics
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[#B42318] hover:bg-[#FDECEA] cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" /> {isDemo ? 'Exit Demo' : 'Sign Out'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {(isRefreshing || pullDistance > 14) && (
          <div className="flex justify-center pt-2 px-3 pointer-events-none">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#05245F] text-white text-[11px] font-semibold px-3.5 py-1.5 shadow-sm">
              <RefreshCw className={classNames('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
              {isRefreshing
                ? 'Refreshing…'
                : pullDistance >= 56
                  ? 'Release to refresh'
                  : 'Pull to refresh'}
            </div>
          </div>
        )}

        {refreshToast && (
          <div className="mx-3 sm:mx-6 mt-2 rounded-xl border border-[#F3D9A4] bg-[#FFF1D6] px-3.5 py-2 text-xs font-medium text-[#7A5A00] flex items-center justify-between gap-2">
            <span>{refreshToast}</span>
            <button
              type="button"
              onClick={() => setRefreshToast(null)}
              className="p-0.5 cursor-pointer shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main
          data-scroll-container
          style={{ overflowAnchor: 'none' }}
          className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-24"
        >
          {children}
        </main>

        <footer
          style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          className="border-t border-[#E6EBF2] dark:border-slate-800 px-6 pt-4 text-xs text-[#5B6475] dark:text-slate-400"
        >
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#168B72] shrink-0" />
              Unofficial stateless portal client — zero storage of credentials or academic records.
            </span>
            {repoUrl && (
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0A4AA8] hover:underline"
              >
                Source Code
              </a>
            )}
          </div>
        </footer>
      </div>

      {/* Floating Green Quick-Action Chat Bubble (hidden when any modal/dialog is open) */}
      {!modalOpen && (
        <div
          style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-4 sm:right-5 z-40"
        >
          {chatOpen && (
            <div className="mb-3 w-60 cvr-card p-2 space-y-1 text-xs shadow-lg">
              <div className="px-2.5 py-1.5 font-bold text-[#05245F] flex items-center justify-between">
                <span>Quick Help</span>
                <button type="button" onClick={() => setChatOpen(false)} className="cursor-pointer">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <Link to="/mentor" onClick={() => setChatOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-[#E8EEF9]">
                <Users className="h-4 w-4 text-[#05245F]" /> Mentor Contact
              </Link>
              <Link to="/grievances" onClick={() => setChatOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-[#E8EEF9]">
                <MessageSquareWarning className="h-4 w-4 text-[#05245F]" /> Grievances
              </Link>
              <Link to="/settings" onClick={() => setChatOpen(false)} className="flex items-center gap-2 rounded-xl px-2.5 py-2 hover:bg-[#E8EEF9]">
                <Settings className="h-4 w-4 text-[#05245F]" /> API Diagnostics
              </Link>
            </div>
          )}
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className="h-11 w-11 sm:h-14 sm:w-14 rounded-full bg-[#25D366] hover:bg-[#128C7E] text-white shadow-lg flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Quick actions"
          >
            <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        </div>
      )}
    </div>
  );
}
