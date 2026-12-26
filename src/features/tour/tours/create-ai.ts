import { Camera } from 'lucide-react';
import type { TourDefinition } from '../tourRegistry';
import type { TourStep } from '../tourSteps';

const steps: TourStep[] = [
  {
    id: 'capture-camera',
    selector: '[data-tour="capture-camera"]',
    placement: 'bottom',
    title: 'Foto aufnehmen',
    body: (ctx) =>
      `Richte deine Kamera auf ein Regal, eine Schublade oder einen Raum – die KI benennt die ${ctx.terminology.bin} und listet den Inhalt auf.`,
    route: '/capture',
    mobilePlacement: 'top',
  },
  {
    id: 'capture-grouping',
    selector: '[data-tour="capture-grouping"]',
    placement: 'top',
    title: 'Beim Aufnehmen gruppieren',
    body: (ctx) =>
      `Aktiviere die Gruppierung, um mehrere Fotos in einem Durchgang in mehrere ${ctx.terminology.bins} zu verwandeln.`,
    route: '/capture',
    mobilePlacement: 'top',
  },
  {
    id: 'group-review',
    selector: '[data-tour="group-review"]',
    placement: 'top',
    title: 'Vor dem Bestätigen prüfen',
    body: 'Ziehe Fotos zwischen Gruppen, benenne um oder führe zusammen, bevor die KI läuft.',
    route: '/capture',
    condition: (ctx) => ctx.canWrite,
    mobilePlacement: 'top',
  },
  {
    id: 'bulk-add-confirm',
    selector: '[data-tour="bulk-add-confirm"]',
    placement: 'top',
    title: 'Alle auf einmal erstellen',
    body: (ctx) =>
      `KI-Vorschläge sind bearbeitbar. Bestätige, um alle ${ctx.terminology.bins} auf einmal zu erstellen.`,
    route: '/capture',
    condition: (ctx) => ctx.canWrite,
    mobilePlacement: 'top',
    buttonLabel: 'Verstanden',
  },
];

export const createAi: TourDefinition = {
  id: 'create-ai',
  title: 'Kisten aus Fotos erstellen',
  summary: 'Fotografieren, gruppieren und KI-Kisten prüfen',
  icon: Camera,
  steps,
};
