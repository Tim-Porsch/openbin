import { Check, Copy, Download, QrCode, RefreshCw, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Disclosure } from '@/components/ui/disclosure';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { getQRCodeStyling, rawQrToDataURL } from '@/lib/qr';
import { cn, getErrorMessage } from '@/lib/utils';
import type { Location } from '@/types';
import { regenerateInvite } from './useLocations';

interface LocationInviteShareProps {
  location: Location;
  variant?: 'card' | 'compact';
}

export function LocationInviteShare({ location, variant = 'card' }: LocationInviteShareProps) {
  const { showToast } = useToast();
  const [linkCopied, setLinkCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);

  const isAdmin = location.role === 'admin';
  const inviteCode = location.invite_code;
  const inviteLink = useMemo(
    () => (inviteCode ? `${window.location.origin}/register?invite=${encodeURIComponent(inviteCode)}` : ''),
    [inviteCode],
  );

  useEffect(() => {
    if (!qrOpen || !inviteLink) {
      setQrUrl(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const Ctor = await getQRCodeStyling();
      const qr = new Ctor({
        width: 256,
        height: 256,
        type: 'canvas',
        data: inviteLink,
        margin: 1,
        dotsOptions: { type: 'square', color: '#000000' },
        backgroundOptions: { color: '#ffffff' },
      });
      const raw = await qr.getRawData('png');
      if (!raw || cancelled) return;
      const url = await rawQrToDataURL(raw);
      if (!cancelled) setQrUrl(url);
    })();
    return () => { cancelled = true; };
  }, [qrOpen, inviteLink]);

  const handleCopyLink = useCallback(async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      showToast({ message: 'Kopieren fehlgeschlagen', variant: 'error' });
    }
  }, [inviteLink, showToast]);

  const handleCopyCode = useCallback(async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    } catch {
      showToast({ message: 'Kopieren fehlgeschlagen', variant: 'error' });
    }
  }, [inviteCode, showToast]);

  const handleShare = useCallback(async () => {
    if (!inviteLink) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Beitritt zu ${location.name}`, url: inviteLink });
      } catch { /* cancelled by user */ }
    } else {
      try {
        await navigator.clipboard.writeText(inviteLink);
        showToast({ message: 'Einladungslink kopiert', variant: 'success' });
      } catch {
        showToast({ message: 'Kopieren fehlgeschlagen', variant: 'error' });
      }
    }
  }, [inviteLink, location.name, showToast]);

  const handleDownloadQr = useCallback(() => {
    if (!qrUrl) return;
    const a = document.createElement('a');
    a.href = qrUrl;
    a.download = `invite-qr-${location.name}.png`;
    a.click();
  }, [qrUrl, location.name]);

  const handleRegenerate = useCallback(async () => {
    setRegenerating(true);
    try {
      await regenerateInvite(location.id);
      setConfirmRegenerate(false);
      showToast({ message: 'Einladungslink neu generiert', variant: 'success' });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Einladungslink konnte nicht neu generiert werden'), variant: 'error' });
    } finally {
      setRegenerating(false);
    }
  }, [location.id, showToast]);

  if (!isAdmin || !inviteCode) return null;

  const role = location.default_join_role === 'viewer' ? 'viewer' : 'member';
  const isCompact = variant === 'compact';

  return (
    <div className={cn('space-y-2', !isCompact && 'pt-3 border-t border-[var(--border-flat)]')}>
      {/* Role chip */}
      <div className="px-0.5">
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-full)] bg-[var(--accent)]/10 text-[var(--accent)] text-[11px] font-medium">
          Beitritt als {role === 'viewer' ? 'Betrachter' : 'Mitglied'}
        </span>
      </div>

      {/* Link row */}
      <div className="flex items-center gap-1.5 p-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)]">
        <span className="flex-1 min-w-0 px-1 text-[13px] text-[var(--text-secondary)] truncate" title={inviteLink}>
          {inviteLink}
        </span>
        <Tooltip content={linkCopied ? 'Kopiert' : 'Link kopieren'} side="top">
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={handleCopyLink}
            className="shrink-0"
            aria-label="Einladungslink kopieren"
          >
            {linkCopied ? <Check className="h-4 w-4 mr-1.5" /> : <Copy className="h-4 w-4 mr-1.5" />}
            {linkCopied ? 'Kopiert' : 'Kopieren'}
          </Button>
        </Tooltip>
        <Tooltip content={qrOpen ? 'QR-Code ausblenden' : 'QR-Code anzeigen'} side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setQrOpen((o) => !o)}
            className="shrink-0"
            aria-label={qrOpen ? 'QR-Code ausblenden' : 'QR-Code anzeigen'}
            aria-pressed={qrOpen}
          >
            <QrCode className="h-4 w-4" />
          </Button>
        </Tooltip>
        <Tooltip content="Teilen" side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleShare}
            className="shrink-0"
            aria-label="Einladungslink teilen"
          >
            <Share2 className="h-4 w-4" />
          </Button>
        </Tooltip>
      </div>

      {/* Helper text */}
      <p className="text-[12px] text-[var(--text-tertiary)] px-0.5">
        Mit diesem Link kann jeder <span className="font-medium text-[var(--text-secondary)]">{location.name}</span> beitreten.
      </p>

      {/* QR code panel */}
      {qrOpen && (
        <div className="flex flex-col items-center gap-3 p-3 rounded-[var(--radius-sm)] bg-[var(--bg-input)]">
          <p className="text-[12px] text-[var(--text-secondary)]">
            Scannen, um <span className="font-semibold">{location.name}</span> beizutreten
          </p>
          {qrUrl ? (
            <img src={qrUrl} alt="QR-Code zur Einladung" className="w-44 h-44 rounded-[var(--radius-md)]" />
          ) : (
            <Skeleton className="w-44 h-44" />
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDownloadQr}
            disabled={!qrUrl}
            className="text-[12px]"
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            Herunterladen
          </Button>
        </div>
      )}

      {/* Manual code disclosure (Regenerate now lives inside) */}
      <div className="pt-1">
        <Disclosure label="Code anzeigen" labelClassName="text-[12px] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] py-1">
          <div className="space-y-2 pt-1">
            <p className="text-[11px] text-[var(--text-tertiary)]">
              Zum manuellen Eingeben im Beitrittsdialog.
            </p>
            <div className="flex items-center gap-1.5 p-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)]">
              <code className="flex-1 min-w-0 text-[12px] font-mono text-[var(--text-primary)] tracking-wider break-all">
                {inviteCode}
              </code>
              <Tooltip content={codeCopied ? 'Kopiert' : 'Code kopieren'} side="top">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleCopyCode}
                  className="shrink-0"
                  aria-label="Einladungscode kopieren"
                >
                  {codeCopied
                    ? <Check className="h-4 w-4 text-[var(--color-success)]" />
                    : <Copy className="h-4 w-4" />}
                </Button>
              </Tooltip>
            </div>
            <button
              type="button"
              onClick={() => setConfirmRegenerate(true)}
              disabled={regenerating}
              className="inline-flex items-center gap-1 text-[12px] text-[var(--text-tertiary)] hover:text-[var(--destructive)] disabled:opacity-50 transition-colors py-1"
              aria-label="Einladungslink neu generieren"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', regenerating && 'animate-spin')} />
              <span>Link neu generieren</span>
            </button>
          </div>
        </Disclosure>
      </div>

      {/* Regenerate confirmation */}
      <Dialog open={confirmRegenerate} onOpenChange={(v) => { if (!regenerating) setConfirmRegenerate(v); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Einladungslink neu generieren?</DialogTitle>
            <DialogDescription>
              Der aktuelle Link und QR-Code funktionieren sofort nicht mehr. Alle, mit denen du sie geteilt hast – auch gedruckte QR-Codes – verlieren den Zugriff, bis du den neuen Link teilst.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmRegenerate(false)}
              disabled={regenerating}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleRegenerate}
              disabled={regenerating}
            >
              {regenerating ? 'Wird neu generiert…' : 'Neu generieren'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
