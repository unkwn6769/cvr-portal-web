import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Award, Clock, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Card, ErrorBanner, PageHeader } from '../components/ui';
import { ErpEmbedPanel } from '../components/ErpEmbedPanel';

export function CertificatesPage() {
  const { repo, activeRoll } = useAuth();
  const [fallbackLink, setFallbackLink] = useState<{ url: string; expiresAt: number } | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!fallbackLink) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [fallbackLink]);

  const launchMutation = useMutation({
    mutationFn: () => repo.getCertificatesLink(activeRoll),
    onSuccess: (res) => {
      const expiresAt = Date.now() + (res.expires_in || 120) * 1000;
      setFallbackLink({ url: res.url, expiresAt });
      setNowMs(Date.now());
      const opened = window.open(res.url, '_blank', 'noopener,noreferrer');
      setPopupBlocked(!opened);
    },
  });

  const secondsLeft = fallbackLink
    ? Math.max(0, Math.floor((fallbackLink.expiresAt - nowMs) / 1000))
    : 0;

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <PageHeader
        title="Certificates"
        subtitle="Request bonafide certificates, study conduct certificates, and official documents via the CVR ERP portal."
      />

      <Card className="space-y-4">
        <div className="flex items-start gap-4">
          <div className="cvr-tile h-14 w-14 rounded-2xl flex items-center justify-center text-[#05245F] shrink-0">
            <Award className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#05245F] dark:text-white">
              CVR Certificates Portal
            </h2>
            <p className="text-xs text-[#5B6475] dark:text-slate-400 leading-relaxed">
              Generates a fresh, single-use ERP SSO link (valid ~120s) and opens the certificates portal directly in a new tab.
            </p>
          </div>
        </div>

        {launchMutation.isError && <ErrorBanner error={launchMutation.error} />}

        <button
          type="button"
          disabled={launchMutation.isPending || !activeRoll}
          onClick={() => launchMutation.mutate()}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#05245F] hover:bg-[#0B2A5C] px-5 py-3 text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
        >
          {launchMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ExternalLink className="h-4 w-4" />
          )}
          Open Certificates Portal
        </button>

        {fallbackLink && (
          <div className="rounded-2xl border border-[#DCE8FA] bg-[#EEF3FC] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-[#05245F]">
                {popupBlocked
                  ? 'Popup blocked — tap the link below to continue'
                  : 'Certificates portal opened in a new tab'}
              </p>
              <p className="text-[#5B6475]">One-time SSO link expires automatically.</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={secondsLeft > 20 ? 'info' : 'danger'}>
                <Clock className="h-3 w-3" />
                {secondsLeft > 0 ? `${secondsLeft}s` : 'Expired'}
              </Badge>
              {secondsLeft > 0 && (
                <a
                  href={fallbackLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#05245F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B2A5C]"
                >
                  Click here to continue
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </Card>

      {fallbackLink && secondsLeft > 0 && (
        <ErpEmbedPanel url={fallbackLink.url} title="CVR Certificates Portal" />
      )}

      <div className="flex items-center gap-2 text-xs text-[#5B6475] px-1">
        <ShieldCheck className="h-4 w-4 text-[#168B72] shrink-0" />
        SSO links are never cached or stored by this client.
      </div>
    </div>
  );
}
