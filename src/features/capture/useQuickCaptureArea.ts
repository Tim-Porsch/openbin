import { useCallback, useMemo, useState } from 'react';
import type { Area } from '@/types';
import { readRememberedQuickCaptureArea, rememberQuickCaptureArea } from './quickCaptureArea';

interface UseQuickCaptureAreaOptions {
  userId: string | null | undefined;
  locationId: string | null | undefined;
  areas: Area[];
  areasLoading?: boolean;
}

interface AreaSelection {
  scope: string | null;
  areaId: string | null;
}

interface CreatedAreas {
  scope: string | null;
  areas: Area[];
  ids: string[];
}

function makeScope(userId: string | null | undefined, locationId: string | null | undefined): string | null {
  if (!locationId) return null;
  return `${userId ?? ''}\u0000${locationId}`;
}

/**
 * Area selection for QuickCapture backed by a per-user+location remembered
 * value. Stored ids are only exposed when they exist in the active location's
 * current area list (or were just created there), so deleted/foreign ids are
 * never preselected or submitted.
 */
export function useQuickCaptureArea({
  userId,
  locationId,
  areas,
  areasLoading = false,
}: UseQuickCaptureAreaOptions) {
  const scope = makeScope(userId, locationId);
  const storedAreaId = useMemo(
    () => readRememberedQuickCaptureArea(userId, locationId),
    [userId, locationId],
  );
  // Explicit picker choice overrides the remembered value for this scope.
  const [selection, setSelection] = useState<AreaSelection | null>(null);
  const [created, setCreated] = useState<CreatedAreas>({ scope, areas, ids: [] });

  const manualAreaId = selection?.scope === scope ? selection.areaId : null;
  const candidateAreaId = selection?.scope === scope ? manualAreaId : storedAreaId;
  const createdIds =
    created.scope === scope && created.areas === areas ? created.ids : [];
  const areaId =
    !areasLoading &&
    candidateAreaId &&
    (areas.some((area) => area.id === candidateAreaId) || createdIds.includes(candidateAreaId))
      ? candidateAreaId
      : null;

  const setAreaId = useCallback(
    (nextAreaId: string | null) => {
      setSelection({ scope, areaId: nextAreaId });
    },
    [scope],
  );

  const handleAreaCreated = useCallback(
    (area: Area) => {
      setCreated((prev) => {
        const ids = prev.scope === scope && prev.areas === areas ? prev.ids : [];
        if (ids.includes(area.id)) return prev;
        return { scope, areas, ids: [...ids, area.id] };
      });
    },
    [scope, areas],
  );

  const commitArea = useCallback(
    (savedAreaId: string | null) => {
      rememberQuickCaptureArea(userId, locationId, savedAreaId);
      setSelection({ scope, areaId: savedAreaId });
    },
    [locationId, scope, userId],
  );

  return { areaId, setAreaId, handleAreaCreated, commitArea };
}
