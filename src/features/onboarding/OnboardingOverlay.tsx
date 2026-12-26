import '@/components/ui/animations.css';
import { PackagePlus, Printer, QrCode, Settings, X } from 'lucide-react';
import { useEffect } from 'react';
import { BrandIcon } from '@/components/BrandIcon';
import { AnimatedHeight } from '@/components/ui/animated-height';
import { closeButton, cn, focusRing } from '@/lib/utils';
import type { OnboardingActions } from './onboardingConstants';
import { markDemoTourDone } from './onboardingConstants';
import type { CompletionAction } from './steps/CompletionStep';
import { CompletionStep } from './steps/CompletionStep';
import { DemoAiShowcase } from './steps/DemoAiShowcase';
import { DemoBrowseStep } from './steps/DemoBrowseStep';
import { DemoWelcomeStep } from './steps/DemoWelcomeStep';
import { useOnboardingActions } from './useOnboardingActions';

const DEMO_COMPLETION_ACTIONS: CompletionAction[] = [
  { icon: PackagePlus, label: 'Alle Kisten durchsuchen', description: 'Entdecke die über 40 vorgefertigten Demo-Kisten', path: '/bins' },
  { icon: Printer, label: 'Etiketten drucken', description: 'Erstelle QR-Etiketten für deine Kisten', path: '/print' },
  { icon: QrCode, label: 'QR-Code scannen', description: 'Scanne ein Etikett mit deiner Kamera', path: '/scan' },
  { icon: Settings, label: 'Einstellungen entdecken', description: 'Passe Begriffe, KI und mehr an', path: '/settings' },
];

export function OnboardingOverlay(props: OnboardingActions) {
  const { step, totalSteps, advanceWithLocation, advanceStep, complete, demoMode, activeLocationId } = props;
  const state = useOnboardingActions(props);
  const { displayedStep, transitioning, navigate } = state;
  const dots = Array.from({ length: totalSteps });

  function handleAction(action: CompletionAction) {
    if (demoMode) markDemoTourDone();
    complete();
    if ('path' in action) navigate(action.path);
    else action.onSelect();
  }

  function handleDashboard() {
    if (demoMode) markDemoTourDone();
    complete();
    navigate('/');
  }

  useEffect(() => {
    if (!demoMode) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') state.handleSkipSetup();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [demoMode, state.handleSkipSetup]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismisses demo only; Escape provides keyboard equivalent
    // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard equivalent handled via document-level Escape listener above
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay-backdrop)]"
      onClick={demoMode ? state.handleSkipSetup : undefined}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: card swallows backdrop clicks so only the backdrop dismisses */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stopPropagation only — no keyboard equivalent needed */}
      <div
        className="flat-heavy rounded-[var(--radius-xl)] w-full max-w-sm mx-5 px-8 py-8 relative max-h-[85vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={state.handleSkipSetup}
          aria-label="Einrichtung schließen"
          className={cn(closeButton, focusRing)}
        >
          <X className="h-4 w-4" />
        </button>
        {/* Progress dots */}
        <div className="flex justify-center gap-2 mb-8">
          {dots.map((_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static progress dots
            <div key={i}
              className={cn(
                'h-2 w-2 rounded-full transition-all duration-300',
                i <= step ? 'bg-[var(--accent)]' : 'bg-[var(--bg-active)]',
                i === step
                  ? 'scale-125'
                  : i < step
                    ? 'opacity-40'
                    : ''
              )}
            />
          ))}
        </div>

        {/* Step content */}
        <AnimatedHeight className="overflow-y-auto scrollbar-hide min-h-0 -mx-2 px-2">
          <div
            key={displayedStep}
            className={cn(
              'onboarding-step-enter',
              transitioning && 'onboarding-step-exit',
            )}
          >
          {displayedStep === 0 && demoMode && activeLocationId && (
            <DemoWelcomeStep activeLocationId={activeLocationId} onAdvance={advanceWithLocation} />
          )}
          {displayedStep === 1 && demoMode && (
            <DemoAiShowcase onNext={advanceStep} />
          )}
          {displayedStep === 2 && demoMode && (
            <DemoBrowseStep onNext={advanceStep} />
          )}
          {displayedStep === 3 && demoMode && (
            <CompletionStep
              icon={<BrandIcon className="h-16 w-16 text-[var(--accent)] mb-5" />}
              title="Tour abgeschlossen"
              subtitle="Das waren die Grundlagen. Leg los und entdecke mehr."
              actions={DEMO_COMPLETION_ACTIONS}
              onAction={handleAction}
              onDashboard={handleDashboard}
            />
          )}
          </div>
        </AnimatedHeight>

      </div>
    </div>
  );
}
