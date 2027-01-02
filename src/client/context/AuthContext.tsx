import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, type PortalRepository } from '../lib/api';
import type { SessionResponse, Ward } from '../../shared/schemas';

const DEMO_SESSION_KEY = 'cvr_demo_session';
const DEMO_BUILD_ENABLED = import.meta.env.VITE_ENABLE_DEMO_ACCOUNT === 'true';

type DemoModule = typeof import('../lib/demo');

interface AuthContextValue {
  repo: PortalRepository;
  authenticated: boolean;
  isDemo: boolean;
  demoEnabled: boolean;
  accountType: 'student' | 'parent';
  wards: Ward[];
  activeRoll: string;
  activeWard: Ward | null;
  sessionChecked: boolean;
  setActiveRoll: (roll: string) => void;
  showPercentagesOverride: boolean;
  setShowPercentagesOverride: (value: boolean) => void;
  completeLogin: (session: SessionResponse) => void;
  enterDemo: (accountType: 'student' | 'parent') => void;
  exitDemo: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function loadDemoModule(): Promise<DemoModule | null> {
  if (import.meta.env.VITE_ENABLE_DEMO_ACCOUNT === 'true') {
    return import('../lib/demo');
  }
  return null;
}

function readStoredDemoType(): 'student' | 'parent' | null {
  if (import.meta.env.VITE_ENABLE_DEMO_ACCOUNT !== 'true') return null;
  try {
    const raw = sessionStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { accountType?: 'student' | 'parent' };
    if (parsed.accountType === 'student' || parsed.accountType === 'parent') {
      return parsed.accountType;
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const demoEnabled = DEMO_BUILD_ENABLED;

  const [demoMod, setDemoMod] = useState<DemoModule | null>(null);
  const [isDemo, setIsDemo] = useState<boolean>(false);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [accountType, setAccountType] = useState<'student' | 'parent'>('student');
  const [wards, setWards] = useState<Ward[]>([]);
  const [activeRoll, setActiveRoll] = useState<string>('');
  const [sessionChecked, setSessionChecked] = useState<boolean>(false);
  const [showPercentagesOverride, setShowPercentagesOverride] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    let lastHiddenAt = 0;

    async function verifySessionOnResume() {
      if (isDemo || !authenticated) return;
      try {
        const session = await api.getSession();
        if (cancelled) return;
        if (session.authenticated) {
          if (session.wards && session.wards.length > 0) {
            setWards(session.wards);
            setActiveRoll((prev) => prev || session.wards[0].roll_number);
          }
        } else {
          // Confirm explicit logged-out state with one short re-check before redirecting to login
          await new Promise((r) => setTimeout(r, 450));
          if (cancelled) return;
          const confirm = await api.getSession();
          if (!cancelled && !confirm.authenticated) {
            queryClient.clear();
            setAuthenticated(false);
            setWards([]);
            setActiveRoll('');
          }
        }
      } catch {
        // Never clear auth or wipe state on transient 403/network errors during app resume
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAt = Date.now();
        return;
      }
      if (document.visibilityState === 'visible') {
        const awayMs = lastHiddenAt ? Date.now() - lastHiddenAt : 0;
        if (awayMs >= 30_000) {
          void verifySessionOnResume();
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [authenticated, isDemo, queryClient]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      if (import.meta.env.VITE_ENABLE_DEMO_ACCOUNT === 'true') {
        const storedType = readStoredDemoType();
        if (storedType) {
          const mod = await loadDemoModule();
          if (cancelled) return;
          if (mod) {
            const session = mod.createDemoSession(storedType);
            setDemoMod(mod);
            setIsDemo(true);
            setAuthenticated(true);
            setAccountType(storedType);
            setWards(session.wards);
            setActiveRoll(session.wards[0]?.roll_number || '');
            setSessionChecked(true);
            return;
          }
        }
      }

      try {
        const session = await api.getSession();
        if (cancelled) return;
        if (session.authenticated) {
          setAuthenticated(true);
          if (session.wards && session.wards.length > 0) {
            setWards(session.wards);
            setActiveRoll((prev) => prev || session.wards[0].roll_number);
          }
        }
      } catch {
        // Stay logged out on initial bootstrap error — never fall back to demo
      } finally {
        if (!cancelled) setSessionChecked(true);
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const repo: PortalRepository =
    isDemo && demoEnabled && demoMod ? demoMod.demoRepository : api;

  const completeLogin = useCallback((session: SessionResponse) => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore
    }
    setIsDemo(false);
    setDemoMod(null);
    setAuthenticated(session.authenticated);
    setAccountType(session.account_type || 'student');
    setWards(session.wards || []);
    setActiveRoll(session.wards?.[0]?.roll_number || '');
    setSessionChecked(true);
  }, []);

  const enterDemo = useCallback(
    (type: 'student' | 'parent') => {
      if (import.meta.env.VITE_ENABLE_DEMO_ACCOUNT !== 'true') return;
      void loadDemoModule().then((mod) => {
        if (!mod) return;
        const session = mod.createDemoSession(type);
        try {
          sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ accountType: type }));
        } catch {
          // Ignore
        }
        queryClient.clear();
        setDemoMod(mod);
        setIsDemo(true);
        setAuthenticated(true);
        setAccountType(type);
        setWards(session.wards);
        setActiveRoll(session.wards[0]?.roll_number || '');
        setSessionChecked(true);
      });
    },
    [queryClient]
  );

  const exitDemo = useCallback(() => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore
    }
    queryClient.clear();
    setIsDemo(false);
    setDemoMod(null);
    setAuthenticated(false);
    setWards([]);
    setActiveRoll('');
  }, [queryClient]);

  const signOut = useCallback(async () => {
    if (isDemo) {
      exitDemo();
      return;
    }
    try {
      await api.logout();
    } catch {
      // Unconditionally clear client state on logout
    }
    queryClient.clear();
    setAuthenticated(false);
    setWards([]);
    setActiveRoll('');
  }, [isDemo, exitDemo, queryClient]);

  const activeWard = useMemo(
    () => wards.find((w) => w.roll_number === activeRoll) || wards[0] || null,
    [wards, activeRoll]
  );

  return (
    <AuthContext.Provider
      value={{
        repo,
        authenticated,
        isDemo: isDemo && demoEnabled,
        demoEnabled,
        accountType,
        wards,
        activeRoll,
        activeWard,
        sessionChecked,
        setActiveRoll,
        showPercentagesOverride,
        setShowPercentagesOverride,
        completeLogin,
        enterDemo,
        exitDemo,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
