import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, GraduationCap, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isValidRollNumber } from '../../shared/endpoints';
import { BrandLogo, CampusBackground } from '../components/Layout';
import { ErrorBanner } from '../components/ui';

export function LoginPage() {
  const { repo, authenticated, demoEnabled, completeLogin, enterDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = (location.state as { from?: string } | null)?.from;
  const redirectTo =
    typeof rawFrom === 'string' && rawFrom.startsWith('/') && !rawFrom.startsWith('//') && rawFrom !== '/login'
      ? rawFrom
      : '/';

  const [selectedRole, setSelectedRole] = useState<'parent' | 'student' | null>(null);
  const [rollNumber, setRollNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [expirySeconds, setExpirySeconds] = useState(0);
  const [otpLimitHint, setOtpLimitHint] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const repoUrl = import.meta.env.VITE_REPO_URL || '';

  const channelsQuery = useQuery({
    queryKey: ['otp-channels'],
    queryFn: () => repo.getOtpChannels(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 250,
    enabled: !authenticated,
  });

  useEffect(() => {
    if (resendSeconds <= 0 && expirySeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((s) => Math.max(0, s - 1));
      setExpirySeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds, expirySeconds]);

  // Redirect smoothly if already holding a valid live or demo session
  if (authenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const accountType = selectedRole || 'student';
  const activeChannel =
    channelsQuery.data?.[accountType]?.[0]?.id ||
    (accountType === 'parent' ? 'sms' : 'whatsapp');
  const activeChannelLabel =
    channelsQuery.data?.[accountType]?.[0]?.label ||
    (accountType === 'parent' ? 'SMS' : 'WhatsApp');

  const handleRequestOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setStatusMessage(null);

    const normalized = rollNumber.trim().toUpperCase();
    if (!isValidRollNumber(normalized)) {
      setError(new Error('Enter a valid roll number (6–15 letters or digits).'));
      return;
    }

    setBusy(true);
    try {
      const res = await repo.requestOtp({
        identifier: normalized,
        identifier_type: 'roll_number',
        account_type: accountType,
        channel: activeChannel,
      });
      setRollNumber(normalized);
      setStatusMessage(res.message);
      setResendSeconds(res.resend_after ?? 120);
      const headerExp = res.otpExpiresInHeader ? Number.parseInt(res.otpExpiresInHeader, 10) : NaN;
      setExpirySeconds(Number.isFinite(headerExp) && headerExp > 0 ? headerExp : (res.expires_in ?? 300));
      if (res.otpLimitHeader) {
        setOtpLimitHint(`Remaining OTP limit header: ${res.otpLimitHeader}`);
      }
      setStep('verify');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedOtp = otp.trim();
    if (!/^\d{4,8}$/.test(cleanedOtp)) {
      setError(new Error('Enter the numeric OTP sent to your registered device.'));
      return;
    }

    setBusy(true);
    try {
      const session = await repo.verifyOtp({
        identifier: rollNumber.trim().toUpperCase(),
        account_type: accountType,
        otp: cleanedOtp,
      });
      completeLogin(session);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const formatMmSs = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen flex flex-col justify-center relative px-4 py-10">
      <CampusBackground />

      <div className="w-full max-w-sm mx-auto space-y-6 relative z-10">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <div className="p-2 rounded-2xl bg-white shadow-sm border border-[#E6EBF2]">
              <BrandLogo size="lg" />
            </div>
          </div>
          <h1 className="font-brand text-2xl sm:text-[26px] font-bold tracking-wide text-[#05245F] dark:text-white leading-tight uppercase">
            CVR College of
            <br />
            Engineering
          </h1>
          <p className="text-base font-medium text-[#111827] dark:text-slate-200 pt-1">
            {selectedRole ? `${selectedRole === 'parent' ? 'Parent' : 'Student'} Login` : 'Continue as'}
          </p>
        </div>

        {/* Step 1: Stacked Parent / Student Cards */}
        {!selectedRole ? (
          <div className="space-y-3.5">
            {channelsQuery.isError && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F3D9A4] bg-[#FFF1D6] px-3 py-2 text-[11px] text-[#7A5A00]">
                <span className="font-medium">
                  Using default OTP channel (WhatsApp / SMS).
                </span>
                <button
                  type="button"
                  onClick={() => channelsQuery.refetch()}
                  className="font-bold underline shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedRole('parent');
                setError(null);
              }}
              className="w-full cvr-card p-4 flex items-center gap-4 text-left hover:border-[#05245F]/30 transition-all cursor-pointer"
            >
              <span className="h-12 w-12 rounded-full bg-[#05245F] text-white flex items-center justify-center shrink-0">
                <Users className="h-6 w-6" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-base font-bold text-[#05245F] dark:text-white">
                  Parent Login
                </span>
                <span className="block text-xs text-[#5B6475] dark:text-slate-400 mt-0.5">
                  Track your ward&apos;s attendance, results &amp; more
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#8A94A6] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('student');
                setError(null);
              }}
              className="w-full cvr-card p-4 flex items-center gap-4 text-left hover:border-[#05245F]/30 transition-all cursor-pointer"
            >
              <span className="h-12 w-12 rounded-full bg-[#0A4AA8] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="h-6 w-6" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-base font-bold text-[#05245F] dark:text-white">
                  Student Login
                </span>
                <span className="block text-xs text-[#5B6475] dark:text-slate-400 mt-0.5">
                  View your own academic details
                </span>
              </span>
              <ChevronRight className="h-5 w-5 text-[#8A94A6] shrink-0" />
            </button>

            {import.meta.env.VITE_ENABLE_DEMO_ACCOUNT === 'true' && demoEnabled && (
              <div className="pt-3 space-y-2.5">
                <div className="relative flex items-center justify-center">
                  <div className="w-full border-t border-[#E3E8F0]" />
                  <span className="bg-[#F5F7FB] dark:bg-slate-950 px-3 text-[11px] font-semibold uppercase tracking-wider text-[#8A94A6] shrink-0">
                    Preview Demo Account
                  </span>
                  <div className="w-full border-t border-[#E3E8F0]" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      enterDemo('student');
                      navigate('/');
                    }}
                    className="rounded-xl border border-[#DCE8FA] bg-[#E8EEF9] hover:bg-[#DCE8FA] py-2 text-xs font-semibold text-[#05245F] cursor-pointer"
                  >
                    Demo Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      enterDemo('parent');
                      navigate('/');
                    }}
                    className="rounded-xl border border-[#DCE8FA] bg-[#E8EEF9] hover:bg-[#DCE8FA] py-2 text-xs font-semibold text-[#05245F] cursor-pointer"
                  >
                    Demo Parent
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Step 2: Roll Number & OTP Verify */
          <div className="cvr-card p-5 space-y-4">
            <button
              type="button"
              onClick={() => {
                setSelectedRole(null);
                setStep('request');
                setOtp('');
                setError(null);
                setStatusMessage(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#05245F] dark:text-sky-300 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" /> Back
            </button>

            {error !== null && <ErrorBanner error={error} />}

            {step === 'request' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="roll"
                    className="block text-xs font-semibold text-[#1F2A44] dark:text-slate-300 mb-1.5"
                  >
                    Roll Number
                  </label>
                  <input
                    id="roll"
                    type="text"
                    autoComplete="username"
                    placeholder="Enter your roll number"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#05245F]"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl bg-[#EEF3FC] dark:bg-slate-800/60 px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[#5B6475] dark:text-slate-300">
                    <Smartphone className="h-4 w-4 text-[#05245F] dark:text-sky-400" />
                    Delivery channel
                  </span>
                  <span className="font-bold text-[#05245F] dark:text-white">
                    {channelsQuery.isLoading ? 'Loading…' : activeChannelLabel}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#05245F] hover:bg-[#0B1F44] disabled:opacity-60 text-white py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  {busy ? 'Sending OTP…' : `Send OTP via ${activeChannelLabel}`}
                </button>

                <p className="text-[11px] text-[#5B6475] dark:text-slate-400 leading-relaxed text-center">
                  CVR limits OTP requests to 3 per 24 hours — stay signed in rather than logging out repeatedly.
                </p>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {statusMessage && (
                  <div className="rounded-xl bg-[#DDF2EC] border border-[#BFE4DA] px-3.5 py-2.5 text-xs text-[#137A63]">
                    {statusMessage}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="otp" className="text-xs font-semibold text-[#1F2A44] dark:text-slate-300">
                      6-digit OTP
                    </label>
                    <span className="text-[11px] font-medium text-[#5B6475] tabular-nums">
                      {expirySeconds > 0 ? `Expires in ${formatMmSs(expirySeconds)}` : 'Expired'}
                    </span>
                  </div>
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    placeholder="Enter OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-xl border border-[#E6EBF2] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-[#05245F]"
                  />
                  {otpLimitHint && (
                    <p className="mt-1 text-[11px] text-[#5B6475] text-center">{otpLimitHint}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#05245F] hover:bg-[#0B1F44] disabled:opacity-60 text-white py-2.5 text-sm font-semibold cursor-pointer"
                >
                  {busy ? 'Verifying…' : 'Verify & Sign In'}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('request');
                      setOtp('');
                      setError(null);
                    }}
                    className="text-[#5B6475] hover:text-[#05245F] cursor-pointer"
                  >
                    Change roll number
                  </button>
                  <button
                    type="button"
                    disabled={resendSeconds > 0 || busy}
                    onClick={() => handleRequestOtp()}
                    className="font-semibold text-[#0A4AA8] disabled:text-[#8A94A6] cursor-pointer"
                  >
                    {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Quiet Privacy Note */}
        <p className="text-[11px] text-[#5B6475] dark:text-slate-400 text-center flex items-center justify-center gap-1.5 flex-wrap">
          <ShieldCheck className="h-3.5 w-3.5 text-[#168B72] shrink-0" />
          Unofficial stateless proxy — zero storage of credentials or records.
          <a
            href="/landing/"
            className="font-semibold text-[#0A4AA8] hover:underline"
          >
            About &amp; Downloads
          </a>
          {repoUrl && (
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#0A4AA8] hover:underline"
            >
              Source
            </a>
          )}
        </p>
      </div>
    </div>
  );
}
