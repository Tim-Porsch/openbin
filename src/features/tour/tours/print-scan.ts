import { Printer } from 'lucide-react';
import type { TourDefinition } from '../tourRegistry';
import { scanButtonSelector, type TourContext, type TourStep } from '../tourSteps';

const steps: TourStep[] = [
  {
    id: 'print-bin-selector',
    selector: '[data-tour="print-bin-selector"]',
    placement: 'right',
    title: (ctx) => `Wähle, welche ${ctx.terminology.bins} gedruckt werden`,
    body: (ctx) =>
      `Drucke Etiketten für einige ${ctx.terminology.bins} oder für alle. Direktlink aus jeder Liste hierher.`,
    route: (ctx: TourContext) => {
      const ids = ctx.binIds.slice(0, 6);
      return ids.length > 0 ? `/print?ids=${ids.join(',')}` : '/print';
    },
    mobilePlacement: 'bottom',
  },
  {
    id: 'print-mode',
    selector: '[data-tour="print-mode"]',
    placement: 'bottom',
    title: 'Etiketten, Namen oder Gegenstandslisten',
    body: 'Wähle ein Format: QR-Etiketten zum Scannen, Namenskarten oder eine vollständige Gegenstandsliste für die Bestandsaufnahme.',
    route: '/print',
    mobilePlacement: 'bottom',
  },
  {
    id: 'print-preset',
    selector: '[data-tour="print-preset"]',
    placement: 'bottom',
    title: 'Anpassen und Vorgaben speichern',
    body: 'Aktiviere „Maße anpassen“, um jeden Rand zu ändern, und speichere deine Änderungen als wiederverwendbare Vorgabe – der nächste Druckauftrag ist nur ein Klick.',
    route: '/print',
    mobilePlacement: 'bottom',
  },
  {
    id: 'scan-qr',
    selector: scanButtonSelector,
    placement: 'bottom',
    title: 'Gedrucktes Etikett scannen',
    body: (ctx) => ctx.isMobile && ctx.canWrite
      ? `Richte die Kamera auf das Etikett und tippe auf den markierten QR-Code, um die ${ctx.terminology.bin} zu öffnen.`
      : `Richte deine Kamera auf ein gedrucktes Etikett, um die ${ctx.terminology.bin} zu öffnen.`,
    route: '/',
    mobilePlacement: 'bottom',
    buttonLabel: 'Verstanden',
  },
];

export const printScan: TourDefinition = {
  id: 'print-scan',
  title: 'Drucken & scannen',
  summary: 'Etikettenformate, Vorgaben und QR-Scan',
  icon: Printer,
  steps,
};
