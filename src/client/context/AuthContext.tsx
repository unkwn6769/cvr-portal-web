import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, type PortalRepository } from '../lib/api';
import {
  createDemoSession,
  DEMO_SESSION_KEY,
  demoRepository,
  isDemoAccountEnabled,
} from '../lib/demo';
import type { SessionResponse, Ward } from '../../shared/schemas';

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

function readStoredDemo(): SessionResponse | null {
  if (!isDemoAccountEnabled()) return null;
  try {
    const raw = sessionStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { accountType?: 'student' | 'parent' };
    if (parsed.accountType === 'student' || parsed.accountType === 'parent') {
      return createDemoSession(parsed.accountType);
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const demoEnabled = isDemoAccountEnabled();

  const initialDemo = useMemo(() => readStoredDemo(), []);
  const [isDemo, setIsDemo] = useState<boolean>(Boolean(initialDemo));
  const [authenticated, setAuthenticated] = useState<boolean>(Boolean(initialDemo));
  const [accountType, setAccountType] = useState<'student' | 'parent'>(
    initialDemo?.account_type || 'student'
  );
  const [wards, setWards] = useState<Ward[]>(initialDemo?.wards || []);
  const [activeRoll, setActiveRoll] = useState<string>(initialDemo?.wards?.[0]?.roll_number || '');
  const [sessionChecked, setSessionChecked] = useState<boolean>(Boolean(initialDemo));
  const [showPercentagesOverride, setShowPercentagesOverride] = useState<boolean>(true);

  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;
    api
      .getSession()
      .then((session) => {
        if (cancelled) return;
        if (session.authenticated) {
          setAuthenticated(true);
          if (session.wards && session.wards.length > 0) {
            setWards(session.wards);
            setActiveRoll((prev) => prev || session.wards[0].roll_number);
          }
        }
      })
      .catch(() => {
        // Stay logged out on error — never fall back to demo
      })
      .finally(() => {
        if (!cancelled) setSessionChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isDemo]);

  const repo: PortalRepository = isDemo && demoEnabled ? demoRepository : api;

  const completeLogin = useCallback((session: SessionResponse) => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore
    }
    setIsDemo(false);
    setAuthenticated(session.authenticated);
    setAccountType(session.account_type || 'student');
    setWards(session.wards || []);
    setActiveRoll(session.wards?.[0]?.roll_number || '');
    setSessionChecked(true);
  }, []);

  const enterDemo = useCallback(
    (type: 'student' | 'parent') => {
      if (!demoEnabled) return;
      const session = createDemoSession(type);
      try {
        sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ accountType: type }));
      } catch {
        // Ignore
      }
      queryClient.clear();
      setIsDemo(true);
      setAuthenticated(true);
      setAccountType(type);
      setWards(session.wards);
      setActiveRoll(session.wards[0]?.roll_number || '');
      setSessionChecked(true);
    },
    [demoEnabled, queryClient]
  );

  const exitDemo = useCallback(() => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore
    }
    queryClient.clear();
    setIsDemo(false);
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
