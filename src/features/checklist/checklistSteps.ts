import type { LucideIcon } from 'lucide-react';
import { MessageCircle, PackagePlus, Printer, Sparkles } from 'lucide-react';
import type { Terminology } from '@/lib/terminology';

export type ChecklistStepId = 'create-bin' | 'add-three-bins' | 'ask-ai' | 'print-label';

export interface ChecklistContext {
  totalBins: number;
  aiAskedAt: string | null;
  printVisitedAt: string | null;
}

export interface ChecklistStep {
  id: ChecklistStepId;
  title: (t: Terminology) => string;
  description: (t: Terminology) => string;
  icon: LucideIcon;
  isComplete: (ctx: ChecklistContext) => boolean;
}

export const CHECKLIST_STEPS: ChecklistStep[] = [
  {
    id: 'create-bin',
    title: (t) => `Erste ${t.bin} hinzufügen`,
    description: () => 'Mach ein Foto und lass die KI die Felder ausfüllen',
    icon: PackagePlus,
    isComplete: (ctx) => ctx.totalBins > 0,
  },
  {
    id: 'add-three-bins',
    title: () => 'Regal einrichten',
    description: (t) => `Lege 3 ${t.bins} an, damit die KI-Suche etwas zum Arbeiten hat`,
    icon: Sparkles,
    isComplete: (ctx) => ctx.totalBins >= 3,
  },
  {
    id: 'ask-ai',
    title: () => 'Frag die KI, wo etwas ist',
    description: (t) => `Stelle eine Frage – die KI durchsucht alle ${t.bins}`,
    icon: MessageCircle,
    isComplete: (ctx) => ctx.aiAskedAt !== null,
  },
  {
    id: 'print-label',
    title: () => 'Erstes Etikett drucken',
    description: () => 'Ein QR-Aufkleber beschleunigt den Zugriff per Antippen',
    icon: Printer,
    isComplete: (ctx) => ctx.printVisitedAt !== null,
  },
];
