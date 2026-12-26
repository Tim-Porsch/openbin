import { CheckSquare } from 'lucide-react';
import type { TourDefinition } from '../tourRegistry';
import { delay, type TourStep } from '../tourSteps';

// Remember the row we programmatically selected so we can un-select only that
// row at the end — preserving any additional rows the user selected themselves.
let autoSelectedRow: HTMLElement | null = null;

function selectFirstRow() {
  const cb = document.querySelector<HTMLElement>(
    '[data-tour="select-toggle"] [role="checkbox"]:not([aria-checked="true"])',
  );
  cb?.click();
  autoSelectedRow = cb;
}

function clearAutoSelection() {
  if (autoSelectedRow?.getAttribute('aria-checked') === 'true') {
    autoSelectedRow.click();
  }
  autoSelectedRow = null;
}

const steps: TourStep[] = [
  {
    id: 'select-toggle',
    selector: '[data-tour="select-toggle"]',
    placement: 'bottom',
    title: (ctx) => `Wähle ${ctx.terminology.bins} für die Massenbearbeitung`,
    body: (ctx) =>
      `Tippe auf das Kontrollkästchen einer Zeile, um ${ctx.terminology.bins} auszuwählen.`,
    route: '/bins',
    mobilePlacement: 'bottom',
  },
  {
    id: 'bulk-action-bar',
    selector: '[data-tour="bulk-action-bar"]',
    placement: 'top',
    title: 'Die Aktionsleiste schaltet Massenbearbeitung frei',
    body: (ctx) =>
      `Wähle eine oder mehrere ${ctx.terminology.bins} aus und diese Leiste erscheint mit allen Massenaktionen: Tags, ${ctx.terminology.areas}, Aussehen, Ausleihstatus oder Löschen.`,
    route: '/bins',
    mobilePlacement: 'top',
    // Select a row so the action bar actually mounts — otherwise the step has
    // no anchor and silently auto-skips.
    beforeShow: async () => {
      selectFirstRow();
      // Let the animation settle so the tooltip anchors on the final rect.
      await delay(250);
    },
  },
  {
    id: 'undo-toast',
    selector: '[data-tour="select-toggle"]',
    placement: 'bottom',
    title: 'Ein Hinweis, ein Rückgängig',
    body: 'Massenlöschungen lassen sich über einen gesammelten Rückgängig-Hinweis zurücknehmen – keine einzelne Bestätigung nötig.',
    route: '/bins',
    mobilePlacement: 'bottom',
    buttonLabel: 'Verstanden',
  },
];

export const bulkEdit: TourDefinition = {
  id: 'bulk-edit',
  title: 'Massenbearbeitung',
  summary: 'Auswählen, Aktionsleiste und gesammeltes Rückgängigmachen',
  icon: CheckSquare,
  steps,
  onEnd: () => {
    clearAutoSelection();
  },
};
