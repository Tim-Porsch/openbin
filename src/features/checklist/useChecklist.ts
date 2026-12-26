import { useCallback, useMemo } from 'react';
import { useAiEnabled } from '@/lib/aiToggle';
import { useTerminology } from '@/lib/terminology';
import { usePermissions } from '@/lib/usePermissions';
import { useUserPreferences } from '@/lib/userPreferences';
import { CHECKLIST_STEPS, type ChecklistStep } from './checklistSteps';

export interface ChecklistRow extends Omit<ChecklistStep, 'title' | 'description'> {
  title: string;
  description: string;
  complete: boolean;
  gated?: boolean;
}

export interface UseChecklistResult {
  steps: ChecklistRow[];
  completedCount: number;
  isHidden: boolean;
  dismiss: () => void;
}

interface UseChecklistArgs {
  totalBins: number;
}

export function useChecklist({ totalBins }: UseChecklistArgs): UseChecklistResult {
  const t = useTerminology();
  const { preferences, updatePreferences } = useUserPreferences();
  const { aiGated } = useAiEnabled();
  const { canCreateBin } = usePermissions();

  const { steps, completedCount, allComplete } = useMemo(() => {
    const ctx = {
      totalBins,
      aiAskedAt: preferences.ai_asked_at,
      printVisitedAt: preferences.print_visited_at,
    };
    const filtered = CHECKLIST_STEPS
      .filter((step) => {
        if (step.id === 'ask-ai' && !preferences.ai_enabled) return false;
        if (step.id === 'print-label' && totalBins < 1) return false;
        return true;
      })
      .map<ChecklistRow>((step) => ({
        ...step,
        title: step.title(t),
        description: step.description(t),
        complete: step.isComplete(ctx),
        gated: step.id === 'ask-ai' ? aiGated : undefined,
      }));
    const completedCount = filtered.filter((s) => s.complete).length;
    return {
      steps: filtered,
      completedCount,
      allComplete: filtered.length > 0 && completedCount === filtered.length,
    };
  }, [totalBins, preferences.ai_asked_at, preferences.print_visited_at, preferences.ai_enabled, aiGated, t]);

  const isHidden =
    !preferences.checklist_eligible
    || preferences.checklist_dismissed_at !== null
    || !canCreateBin
    || allComplete;

  const dismiss = useCallback(() => {
    updatePreferences({ checklist_dismissed_at: new Date().toISOString() });
  }, [updatePreferences]);

  return { steps, completedCount, isHidden, dismiss };
}
