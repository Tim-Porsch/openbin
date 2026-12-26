import { Shuffle } from 'lucide-react';
import type { TourDefinition } from '../tourRegistry';
import type { TourStep } from '../tourSteps';

const steps: TourStep[] = [
  {
    id: 'reorganize-mode',
    selector: '[data-tour="reorganize-mode"]',
    placement: 'bottom',
    title: 'Kisten oder Tags neu gruppieren',
    body: (ctx) =>
      `Wähle den Modus für ${ctx.terminology.bins}, um überfüllte ${ctx.terminology.bins} aufzuteilen oder zusammenzuführen; im Tags-Modus vereinheitlichst du die Tags über alle ${ctx.terminology.bins}.`,
    route: '/reorganize',
    condition: (ctx) => ctx.canWrite && ctx.aiEnabled,
    mobilePlacement: 'bottom',
  },
  {
    id: 'reorganize-selector',
    selector: '[data-tour="reorganize-selector"]',
    placement: 'right',
    title: 'KI fokussieren',
    body: (ctx) =>
      `Wähle ein paar ${ctx.terminology.bins} oder Tags aus. Die KI arbeitet mit fokussierten Eingaben besser als mit dem ganzen ${ctx.terminology.location}.`,
    route: '/reorganize',
    condition: (ctx) => ctx.canWrite && ctx.aiEnabled,
    mobilePlacement: 'bottom',
  },
  {
    id: 'reorganize-submit',
    selector: '[data-tour="reorganize-submit"]',
    placement: 'left',
    title: 'Vorschau, dann anwenden',
    body: 'Sieh dir jede Änderung vor dem Übernehmen an. Nichts bewegt sich, bis du zustimmst.',
    route: '/reorganize',
    condition: (ctx) => ctx.canWrite && ctx.aiEnabled,
    mobilePlacement: 'top',
    buttonLabel: 'Verstanden',
  },
];

export const reorganize: TourDefinition = {
  id: 'reorganize',
  title: 'Mit KI neu ordnen',
  summary: 'Kisten umgruppieren oder Tags zusammenführen',
  icon: Shuffle,
  steps,
};
