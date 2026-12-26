import { lazy, Suspense, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioOption } from '@/components/ui/radio-option';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';
import { usePlan } from '@/lib/usePlan';
import { cn, getErrorMessage } from '@/lib/utils';
import type { CheckoutAction } from '@/types';
import { exportZip } from '../exportImport';

const DELETION_GRACE_PERIOD_DAYS = 30;
const CONFIRM_PHRASE = 'mein konto löschen';

type Step = 'summary' | 'subscription' | 'confirm';
type RefundPolicy = 'none' | 'prorated';

const CheckoutLink = __EE__
  ? lazy(() => import('@/ee/checkoutAction').then(m => ({ default: m.CheckoutLink })))
  : (() => null) as React.FC<{ action: CheckoutAction; className?: string; children: React.ReactNode; target?: '_self' | '_blank' }>;

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteAccountDialog({ open, onOpenChange }: DeleteAccountDialogProps) {
  const { user, deleteAccount, activeLocationId } = useAuth();
  const t = useTerminology();
  const { planInfo, isSelfHosted } = usePlan();
  const { showToast } = useToast();

  const hasPassword = user?.hasPassword !== false;
  const hasActiveSub =
    !isSelfHosted &&
    !!user &&
    user.plan !== undefined &&
    user.plan !== 'free' &&
    user.subscriptionStatus === 'active';

  const [step, setStep] = useState<Step>('summary');
  const [refundPolicy, setRefundPolicy] = useState<RefundPolicy>('none');
  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  async function handleExportData() {
    if (!activeLocationId || exporting) return;
    setExporting(true);
    try {
      await exportZip(activeLocationId);
      showToast({ message: 'Backup heruntergeladen', variant: 'success' });
    } catch (err) {
      showToast({
        message: getErrorMessage(err, 'Backup konnte nicht heruntergeladen werden'),
        variant: 'error',
      });
    } finally {
      setExporting(false);
    }
  }

  // Reset state when dialog closes
  useEffect(() => {
    if (!open) {
      // Defer reset slightly so exit animation isn't disturbed
      const id = window.setTimeout(() => {
        setStep('summary');
        setRefundPolicy('none');
        setConfirmText('');
        setPassword('');
        setSubmitting(false);
        setError(null);
      }, 200);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!user) return null;

  const totalSteps = hasActiveSub ? 3 : 2;
  const stepNumber = step === 'summary' ? 1 : step === 'subscription' ? 2 : hasActiveSub ? 3 : 2;

  function goNext() {
    setError(null);
    if (step === 'summary') {
      setStep(hasActiveSub ? 'subscription' : 'confirm');
    } else if (step === 'subscription') {
      setStep('confirm');
    }
  }

  function goBack() {
    setError(null);
    if (step === 'confirm') {
      setStep(hasActiveSub ? 'subscription' : 'summary');
    } else if (step === 'subscription') {
      setStep('summary');
    }
  }

  const confirmTextValid = confirmText === CONFIRM_PHRASE;
  const passwordValid = !hasPassword || password.length > 0;
  const canSubmit = confirmTextValid && passwordValid && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await deleteAccount(
        hasPassword ? password : undefined,
        refundPolicy,
      );
      showToast({
        message: result.scheduledAt
          ? `Konto zur Löschung vorgemerkt am ${new Date(result.scheduledAt).toLocaleDateString('de-DE')}`
          : 'Konto gelöscht',
        variant: 'success',
      });
      // auth state already cleared by deleteAccount
    } catch (err) {
      setError(getErrorMessage(err, 'Konto konnte nicht gelöscht werden'));
      setSubmitting(false);
    }
  }

  const planLabel = user.plan ? user.plan.charAt(0).toUpperCase() + user.plan.slice(1) : '';
  const periodLabel = planInfo?.billingPeriod === 'annual' ? 'jährlich' : 'vierteljährlich';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 mb-1">
            <DialogTitle>
              {step === 'summary' && 'Konto löschen'}
              {step === 'subscription' && 'Abo kündigen'}
              {step === 'confirm' && 'Kontolöschung bestätigen'}
            </DialogTitle>
            <span className="text-[12px] text-[var(--text-tertiary)] shrink-0">
              Schritt {stepNumber} von {totalSteps}
            </span>
          </div>
          {step === 'summary' && (
            <DialogDescription>
              Du bist dabei, <span className="font-medium text-[var(--text-secondary)]">{user.email}</span> zu löschen.
            </DialogDescription>
          )}
          {step === 'subscription' && (
            <DialogDescription>
              Wähle, wie mit deinem aktiven Abo umgegangen werden soll.
            </DialogDescription>
          )}
          {step === 'confirm' && (
            <DialogDescription>
              Diese Aktion ist nach der {DELETION_GRACE_PERIOD_DAYS}-tägigen Wiederherstellungsfrist unwiderruflich.
            </DialogDescription>
          )}
        </DialogHeader>

        {error && (
          <div
            role="alert"
            className="mb-4 px-3.5 py-2.5 rounded-[var(--radius-md)] bg-[var(--destructive)]/10 border border-[var(--destructive)]/30 text-[13px] text-[var(--destructive)]"
          >
            {error}
          </div>
        )}

        {step === 'summary' && (
          <div className="space-y-4">
            <div className="space-y-2 text-[14px] text-[var(--text-secondary)]">
              <p>
                Dies löscht dein Konto dauerhaft in{' '}
                <span className="font-medium text-[var(--text-primary)]">{DELETION_GRACE_PERIOD_DAYS} Tagen</span>.
              </p>
              <p>Bis dahin kannst du dein Konto durch Anmelden wiederherstellen.</p>
            </div>
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)] mb-2">Was gelöscht wird:</p>
              <ul className="text-[13px] text-[var(--text-secondary)] list-disc pl-5 space-y-1">
                <li>Alle {t.Bins} und Gegenstände in {t.Locations}, in denen du das einzige Mitglied bist</li>
                <li>Alle Fotos und Anhänge, die du hochgeladen hast</li>
                <li>Deine API-Schlüssel und persönlichen Einstellungen</li>
                <li>Mit anderen geteilte {t.Locations} bleiben erhalten</li>
              </ul>
              <div className="pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleExportData}
                  disabled={exporting || !activeLocationId}
                  className="text-sm"
                >
                  {exporting ? 'Wird heruntergeladen…' : '↓ Meine Daten zuerst herunterladen'}
                </Button>
                <p className="text-xs text-[var(--text-tertiary)] mt-1">
                  {`Hol dir vor dem Löschen eine Kopie deiner ${t.Bins}, Gegenstände, Fotos und Tags.`}
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Abbrechen
              </Button>
              <Button type="button" variant="destructive" onClick={goNext}>
                Weiter
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === 'subscription' && (
          <div className="space-y-4">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Du hast ein aktives{' '}
              <span className="font-medium text-[var(--text-primary)]">{planLabel}</span>-Abo mit Abrechnung{' '}
              <span className="font-medium text-[var(--text-primary)]">{periodLabel}</span>.
            </p>
            <div className="space-y-2">
              <RadioOption
                selected={refundPolicy === 'none'}
                onClick={() => setRefundPolicy('none')}
                label="Jetzt kündigen und Abrechnung stoppen"
                description="Keine Rückerstattung für die nicht genutzte Zeit."
              />
              <RadioOption
                selected={refundPolicy === 'prorated'}
                onClick={() => setRefundPolicy('prorated')}
                label="Kündigen und nicht genutzte Zeit erstatten"
                description="Für den Rest des Abrechnungszeitraums wird eine anteilige Rückerstattung ausgezahlt."
              />
            </div>
            {planInfo?.portalAction && __EE__ && (
              <p className="text-[12px] text-[var(--text-tertiary)]">
                Oder{' '}
                <Suspense fallback={<span>kündige dein Abo</span>}>
                  <CheckoutLink
                    action={planInfo.portalAction}
                    target="_blank"
                    className="text-[var(--accent)] hover:underline"
                  >
                    kündige einfach dein Abo
                  </CheckoutLink>
                </Suspense>, ohne dein Konto zu löschen.
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={goBack}>
                Zurück
              </Button>
              <Button type="button" variant="destructive" onClick={goNext}>
                Weiter
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === 'confirm' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="confirm-phrase">
                Tippe <span className="font-mono text-[var(--text-primary)]">{CONFIRM_PHRASE}</span> ein, um zu bestätigen
              </Label>
              <Input
                id="confirm-phrase"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoComplete="off"
                placeholder={CONFIRM_PHRASE}
                aria-invalid={confirmText.length > 0 && !confirmTextValid}
              />
            </div>
            {hasPassword && (
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Gib dein Passwort ein</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Passwort"
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={goBack} disabled={submitting}>
                Zurück
              </Button>
              <Button type="submit" variant="destructive" disabled={!canSubmit}>
                {submitting ? 'Wird gelöscht...' : 'Konto löschen'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface DeletionPendingBannerProps {
  scheduledAt: string;
}

export function DeletionPendingBanner({ scheduledAt }: DeletionPendingBannerProps) {
  const date = new Date(scheduledAt).toLocaleDateString('de-DE', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return (
    <output
      className={cn(
        'block mb-4 px-4 py-3 rounded-[var(--radius-md)]',
        'bg-[var(--destructive)]/8 border border-[var(--destructive)]/30',
        'text-[13px] text-[var(--text-secondary)]',
      )}
    >
      <p className="font-medium text-[var(--destructive)] mb-1">Konto zur Löschung vorgemerkt</p>
      <p>
        Dein Konto ist zur Löschung am{' '}
        <span className="font-medium text-[var(--text-primary)]">{date}</span> vorgemerkt. Melde dich vorher wieder an, um es wiederherzustellen.
      </p>
    </output>
  );
}
