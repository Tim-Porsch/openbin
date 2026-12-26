import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { pinBin, unpinBin } from '@/features/pins/usePins';
import { useAuth } from '@/lib/auth';
import type { Terminology } from '@/lib/terminology';
import { haptic } from '@/lib/utils';
import type { Bin } from '@/types';
import { addBin, deleteBin, restoreBin } from './useBins';

export function useBulkActions(
  bins: Bin[],
  selectedIds: Set<string>,
  clearSelection: () => void,
  showToast: (toast: { message: string; action?: { label: string; onClick: () => void } }) => void,
  t: Terminology,
) {
  const { activeLocationId } = useAuth();
  const navigate = useNavigate();
  const [isBusy, setIsBusy] = useState(false);
  const selected = useMemo(
    () => bins.filter((b) => selectedIds.has(b.id)),
    [bins, selectedIds],
  );

  const majorityUnpinned = useMemo(
    () => selected.filter((b) => !b.is_pinned).length >= selected.length / 2,
    [selected],
  );

  const pinLabel = majorityUnpinned ? 'Anheften' : 'Lösen';

  const bulkDelete = useCallback(async () => {
    setIsBusy(true);
    try {
      const snapshots: Bin[] = selected.map((b) => ({ ...b }));
      await Promise.all(selected.map((b) => deleteBin(b.id)));
      haptic([50, 30, 50]);
      clearSelection();
      showToast({
        message: `${snapshots.length} ${snapshots.length === 1 ? t.bin : t.bins} gelöscht`,
        action: {
          label: 'Rückgängig',
          onClick: async () => {
            for (const bin of snapshots) {
              await restoreBin(bin);
            }
          },
        },
      });
    } finally {
      setIsBusy(false);
    }
  }, [selected, clearSelection, showToast, t]);

  const bulkPinToggle = useCallback(async () => {
    setIsBusy(true);
    try {
      if (majorityUnpinned) {
        await Promise.all(selected.filter((b) => !b.is_pinned).map((b) => pinBin(b.id)));
      } else {
        await Promise.all(selected.filter((b) => b.is_pinned).map((b) => unpinBin(b.id)));
      }
      clearSelection();
    } finally {
      setIsBusy(false);
    }
  }, [selected, majorityUnpinned, clearSelection]);

  const bulkDuplicate = useCallback(async () => {
    if (!activeLocationId) return;
    setIsBusy(true);
    try {
      const ids: string[] = [];
      for (const bin of selected) {
        const newBin = await addBin({
          name: `${bin.name} (Kopie)`,
          locationId: activeLocationId,
          items: bin.items.map((i) => i.name),
          notes: bin.notes,
          tags: [...bin.tags],
          areaId: bin.area_id,
          icon: bin.icon,
          color: bin.color,
          cardStyle: bin.card_style,
          visibility: bin.visibility,
          customFields: bin.custom_fields ? { ...bin.custom_fields } : undefined,
        });
        ids.push(newBin.id);
      }
      clearSelection();
      if (ids.length === 1) {
        navigate(`/bin/${ids[0]}`);
        showToast({ message: `„${selected[0].name}“ dupliziert` });
      } else {
        showToast({ message: `${ids.length} ${t.bins} dupliziert` });
      }
    } finally {
      setIsBusy(false);
    }
  }, [selected, activeLocationId, clearSelection, showToast, navigate, t]);

  return { bulkDelete, bulkPinToggle, bulkDuplicate, pinLabel, isBusy };
}
