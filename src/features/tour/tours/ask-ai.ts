import { MessageCircle } from 'lucide-react';
import { formatKeys } from '@/lib/shortcuts';
import type { TourDefinition } from '../tourRegistry';
import { delay, type TourStep } from '../tourSteps';

const steps: TourStep[] = [
  {
    id: 'open-palette',
    selector: '[data-tour="ask-composer"]',
    placement: 'bottom',
    title: 'Frag einfach',
    body: (ctx) => {
      if (ctx.isMobile) return `Frag, wo etwas ist, oder sag der KI, was sie tun soll.`;
      const [shortcut] = formatKeys('mod+j');
      return `Öffne „KI fragen“ mit ${shortcut} von überall.`;
    },
    route: '/',
    mobilePlacement: 'bottom',
    // Open the dialog once on entry; subsequent steps rely on it staying open.
    // Tour-level `onEnd` handles the close so we don't flash open/closed between steps.
    beforeShow: async (ctx) => {
      ctx.openCommandInput();
      await delay(400);
    },
  },
  {
    id: 'voice-input',
    selector: '[data-tour="voice-input"]',
    placement: 'top',
    title: 'Sprechen statt tippen',
    body: 'Tippe auf das Mikro zum Diktieren – ideal, wenn du gerade keine Hand frei hast.',
    route: '/',
    mobilePlacement: 'top',
  },
  {
    id: 'photo-to-bin',
    selector: '[data-tour="photo-to-bin"]',
    placement: 'top',
    title: 'Foto in den Chat ziehen',
    body: (ctx) =>
      `Hänge ein Foto an und die KI erstellt daraus eine ${ctx.terminology.bin} – inklusive Gegenstände, Tags und Notizen.`,
    route: '/',
    condition: (ctx) => ctx.canWrite,
    mobilePlacement: 'top',
  },
  {
    id: 'try-query',
    selector: '[data-tour="ask-composer"]',
    placement: 'top',
    title: 'Teste eine Anfrage',
    body: (ctx) =>
      `Frag „Wo sind die Batterien?“ oder „Erstelle eine ${ctx.terminology.bin} für Küchenutensilien“.`,
    route: '/',
    mobilePlacement: 'top',
    buttonLabel: 'Verstanden',
  },
];

export const askAi: TourDefinition = {
  id: 'ask-ai',
  title: 'KI fragen & Sprache',
  summary: 'Befehlspalette, Diktat, Foto zur Kiste',
  icon: MessageCircle,
  steps,
  onEnd: (ctx) => {
    ctx.closeCommandInput();
  },
};
