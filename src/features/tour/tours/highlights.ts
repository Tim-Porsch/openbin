import { Sparkles } from 'lucide-react';
import { formatKeys } from '@/lib/shortcuts';
import type { TourDefinition } from '../tourRegistry';
import { scanButtonSelector, type TourStep } from '../tourSteps';

const steps: TourStep[] = [
  {
    id: 'dashboard-overview',
    selector: '[data-tour="dashboard-overview"]',
    mobileSelector: '[data-shortcut-search]',
    placement: 'bottom',
    title: 'Willkommen zu Hause',
    body: (ctx) => ctx.isMobile
      ? `Hier findest du deine ${ctx.terminology.bins}. Suche nach Namen, Tags oder Gegenständen und grenze die Treffer mit Filtern ein.`
      :
      `Deine Übersicht zeigt angeheftete ${ctx.terminology.bins}, letzte Scans, Ausleihen und eine Aktivitäts-Heatmap, damit du siehst, was gerade läuft.`,
    route: '/',
    mobilePlacement: 'bottom',
  },
  {
    id: 'ask-ai',
    selector: (ctx) =>
      ctx.isMobile
        ? '[data-shortcut-search]'
        : '[data-tour="ask-ai-button"]',
    placement: 'bottom',
    title: (ctx) => (ctx.aiEnabled ? 'Frag die KI alles' : `Finde deine ${ctx.terminology.bins}`),
    body: (ctx) => {
      if (!ctx.aiEnabled) {
        return `Nutze die Suchleiste, um ${ctx.terminology.bins} nach Name, Tag oder Inhalt zu finden.`;
      }
      if (ctx.isMobile) return 'Gib deine Frage ein und tippe auf „KI fragen“. Du kannst sie vor dem Absenden noch bearbeiten.';
      const [shortcut] = formatKeys('mod+j');
      return `Frag, wo etwas ist, oder sag, was zu tun ist – die KI kann ${ctx.terminology.bins} erstellen, bearbeiten und finden. Probier ${shortcut}.`;
    },
    route: '/',
    condition: (ctx) => ctx.aiEnabled,
    mobilePlacement: 'top',
  },
  {
    id: 'scan-qr',
    selector: scanButtonSelector,
    placement: 'bottom',
    title: 'Scannen oder suchen',
    body: (ctx) => ctx.isMobile && ctx.canWrite
      ? `Fotografiere eine neue ${ctx.terminology.bin} oder tippe direkt auf den markierten QR-Code im Kamerabild.`
      : `Richte deine Kamera auf ein Etikett, um direkt zu dieser ${ctx.terminology.bin} zu springen, oder tippe den 6-stelligen Code ein.`,
    route: '/',
    mobilePlacement: 'bottom',
  },
  {
    id: 'nav-sidebar',
    selector: '[data-tour="nav-sidebar"]',
    placement: 'right',
    title: (ctx) => `Ansichten über ${ctx.terminology.bins} hinweg`,
    body: (ctx) =>
      `Öffne Gegenstände, Tags oder ${ctx.terminology.Areas} für Ansichten über ${ctx.terminology.bins} hinweg und Massenbearbeitung – plus Papierkorb und Aktivitätsprotokoll.`,
    route: '/',
    mobileSelector: 'nav[aria-label="Hauptnavigation"]',
    mobilePlacement: 'top',
  },
  {
    id: 'cta',
    mobileSelector: '[data-shortcut-search]',
    selector: (ctx) => {
      if (ctx.canWrite && ctx.aiEnabled) return '[data-tour="ask-ai-button"]';
      if (ctx.canWrite) return '[data-tour="new-bin-button"]';
      return '[data-shortcut-search]';
    },
    placement: 'bottom',
    title: 'Das waren die Highlights',
    body: (ctx) => {
      if (ctx.canWrite && ctx.aiEnabled) {
        return `Probier „Erstelle eine ${ctx.terminology.bin} für Küchenutensilien“, um loszulegen. Weitere Touren findest du über die „?“-Schaltfläche auf jeder Seite oder in den Einstellungen.`;
      }
      if (ctx.canWrite) {
        return `Erstelle deine nächste ${ctx.terminology.bin}, um loszulegen. Weitere Touren findest du über die „?“-Schaltfläche auf jeder Seite oder in den Einstellungen.`;
      }
      return `Weitere Touren findest du über die „?“-Schaltfläche auf jeder Seite oder in den Einstellungen.`;
    },
    route: '/',
    mobilePlacement: 'bottom',
    buttonLabel: (ctx) => {
      if (ctx.canWrite && ctx.aiEnabled) return 'Ausprobieren';
      if (ctx.canWrite) return `${ctx.terminology.bin} erstellen`;
      return 'Verstanden';
    },
  },
];

export const highlights: TourDefinition = {
  id: 'highlights',
  title: 'Highlights',
  summary: 'Übersicht, KI fragen, Scannen und Ansichten über Kisten hinweg',
  icon: Sparkles,
  steps,
  autoFire: true,
};
