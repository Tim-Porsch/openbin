import { Package } from 'lucide-react';
import type { TourDefinition } from '../tourRegistry';
import type { TourContext, TourStep } from '../tourSteps';

const route = (ctx: TourContext) =>
  ctx.firstBinId ? `/bin/${ctx.firstBinId}` : '/';

const steps: TourStep[] = [
  {
    id: 'bin-qr',
    selector: '[data-tour="bin-qr"]',
    placement: 'top',
    title: (ctx) => `Jede ${ctx.terminology.bin} hat einen Code`,
    body: (ctx) =>
      `Der 6-stellige Code ist ein druckbarer QR-Code. Kleb ihn auf die ${ctx.terminology.bin} – alle in diesem ${ctx.terminology.location} können ihn scannen oder eintippen.`,
    route,
    condition: (ctx) => ctx.firstBinId !== null,
    mobilePlacement: 'top',
  },
  {
    id: 'quick-add',
    selector: '[data-tour="quick-add"]',
    placement: 'top',
    title: 'Gegenstände schnell hinzufügen',
    body: (ctx) =>
      ctx.aiEnabled
        ? 'Tippe „3 Schraubendreher, ein Maßband“ und tippe auf das Funkeln – die KI zerlegt es in Gegenstände mit Mengen.'
        : 'Tippe einen Gegenstand ein und drücke Enter. Für mehrere fügst du eine kommagetrennte Liste ein.',
    route,
    condition: (ctx) => ctx.canWrite && ctx.firstBinId !== null,
    mobilePlacement: 'top',
  },
  {
    id: 'bin-tabs',
    selector: '[data-tour="bin-tabs"]',
    placement: 'bottom',
    title: 'Sieh, was passiert',
    body: (ctx) =>
      `Wechsle die Tabs für Dateien, Nutzungs-Heatmap und Aktivität – sieh, wann diese ${ctx.terminology.bin} zuletzt geöffnet wurde und was sich geändert hat.`,
    route,
    condition: (ctx) => ctx.firstBinId !== null,
    mobilePlacement: 'bottom',
  },
  {
    id: 'bin-appearance',
    selector: '[data-tour="bin-appearance"]',
    placement: 'top',
    title: (ctx) => `Tags, ${ctx.terminology.area} und Aussehen`,
    body: (ctx) =>
      `Tags filtern über alle ${ctx.terminology.bins}, ${ctx.terminology.areas} gruppieren sie und das Aussehen bestimmt gedruckte Etiketten.`,
    route,
    condition: (ctx) => ctx.firstBinId !== null,
    mobilePlacement: 'top',
  },
  {
    id: 'bin-toolbar',
    selector: '[data-tour="bin-toolbar"]',
    placement: 'bottom',
    title: 'Bearbeiten, anheften, drucken, duplizieren',
    body: 'Die Werkzeugleiste hat alle Aktionen: Inhalt bearbeiten, zum Schnellzugriff anheften, Etikett drucken, duplizieren oder verschieben.',
    route,
    condition: (ctx) => ctx.firstBinId !== null,
    mobilePlacement: 'bottom',
    buttonLabel: 'Verstanden',
  },
];

export const binAnatomy: TourDefinition = {
  id: 'bin-anatomy',
  title: 'In einer Kiste',
  summary: 'Gegenstände, Tags, QR, Tabs, Werkzeugleiste',
  icon: Package,
  steps,
};
