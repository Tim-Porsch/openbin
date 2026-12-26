import { useCallback, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { Events, notify } from '@/lib/eventBus';
import { useTerminology } from '@/lib/terminology';
import { pluralize } from '@/lib/utils';

type ToastFn = (toast: { message: string; variant?: 'error' | 'success' }) => void;

export function useTagBulkActions(locationId: string | null, clearSelection: () => void, showToast: ToastFn) {
  const t = useTerminology();
  const [isBusy, setIsBusy] = useState(false);

  function notifyTagsChanged() {
    notify(Events.BINS);
    notify(Events.TAG_COLORS);
  }

  const bulkDelete = useCallback(
    async (tags: string[]) => {
      if (!locationId) return;
      setIsBusy(true);
      try {
        const { tagsDeleted, binsUpdated } = await apiFetch<{ tagsDeleted: number; binsUpdated: number; orphanedChildren: number }>(
          '/api/tags/bulk-delete',
          { method: 'POST', body: { locationId, tags } },
        );
        notifyTagsChanged();
        clearSelection();
        showToast({ message: `${pluralize(tagsDeleted, 'Tag', 'Tags')} aus ${pluralize(binsUpdated, t.bin, t.bins)} gelöscht` });
      } finally {
        setIsBusy(false);
      }
    },
    [locationId, clearSelection, showToast, t],
  );

  const bulkSetParent = useCallback(
    async (tags: string[], parentTag: string | null) => {
      if (!locationId) return;
      setIsBusy(true);
      try {
        const { tagsUpdated } = await apiFetch<{ tagsUpdated: number }>(
          '/api/tags/bulk-set-parent',
          { method: 'POST', body: { locationId, tags, parentTag } },
        );
        notifyTagsChanged();
        clearSelection();
        const action = parentTag ? 'gesetzt' : 'entfernt';
        showToast({ message: `Übergeordnetes Tag für ${pluralize(tagsUpdated, 'Tag', 'Tags')} ${action}` });
      } finally {
        setIsBusy(false);
      }
    },
    [locationId, clearSelection, showToast],
  );

  const bulkSetColor = useCallback(
    async (tags: string[], color: string) => {
      if (!locationId) return;
      setIsBusy(true);
      try {
        const { tagsUpdated } = await apiFetch<{ tagsUpdated: number }>(
          '/api/tags/bulk-set-color',
          { method: 'POST', body: { locationId, tags, color } },
        );
        notifyTagsChanged();
        clearSelection();
        showToast({ message: `Farbe für ${pluralize(tagsUpdated, 'Tag', 'Tags')} gesetzt` });
      } finally {
        setIsBusy(false);
      }
    },
    [locationId, clearSelection, showToast],
  );

  const bulkMerge = useCallback(
    async (fromTags: string[], toTag: string) => {
      if (!locationId) return;
      setIsBusy(true);
      try {
        const { binsUpdated } = await apiFetch<{ tagsMerged: number; binsUpdated: number; childrenReassigned: number }>(
          '/api/tags/bulk-merge',
          { method: 'POST', body: { locationId, fromTags, toTag } },
        );
        notifyTagsChanged();
        clearSelection();
        showToast({ message: `${pluralize(fromTags.length, 'Tag', 'Tags')} in ${pluralize(binsUpdated, t.bin, t.bins)} zu "${toTag}" zusammengeführt` });
      } finally {
        setIsBusy(false);
      }
    },
    [locationId, clearSelection, showToast, t],
  );

  return { bulkDelete, bulkSetParent, bulkSetColor, bulkMerge, isBusy };
}
