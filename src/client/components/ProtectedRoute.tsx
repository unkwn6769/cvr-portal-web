import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Layout } from './Layout';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { authenticated, sessionChecked } = useAuth();
  const location = useLocation();

  if (!sessionChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F7FB] dark:bg-slate-950 px-4">
        <div className="cvr-card px-8 py-7 flex flex-col items-center gap-3 text-center">
          <Loader2 className="h-7 w-7 text-[#05245F] dark:text-sky-400 animate-spin" />
          <p className="text-sm font-semibold text-[#05245F] dark:text-white">
            Loading portal…
          </p>
          <p className="text-xs text-[#5B6475] dark:text-slate-400">
            Checking your active session
          </p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <Layout>{children}</Layout>;
}
