import { Camera, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { useAiStream } from '@/features/ai/useAiStream';
import { CapturePageBulkGroup } from '@/features/capture/CapturePageBulkGroup';
import { buildAiPhotoFormData, compressPhotosForAi } from '@/features/photos/aiPhotoFormData';
import { notifyPhotosChanged } from '@/features/photos/usePhotos';
import { apiFetch } from '@/lib/api';
import type { Bin, ItemCheckout } from '@/types';
import { type Comparison, inventoryDiff } from './inventoryDiff';
import { notifyBinsChanged } from './useBins';

type Props = { bin: Bin; photoIds: string[]; checkouts?: ItemCheckout[] };
function refresh() {
  notifyBinsChanged();
  notifyPhotosChanged();
}

export function InventoryUpdate(props: Props) {
  const [snapshot, setSnapshot] = useState<Props | null>(null);
  return (
    <>
      <Button className="mb-3" variant="outline" onClick={() => setSnapshot(props)}>
        <Camera className="size-4" />
        Update inventory
      </Button>
      {snapshot && <InventorySession {...snapshot} close={() => setSnapshot(null)} />}
    </>
  );
}

function InventorySession({ bin, photoIds, checkouts, close }: Props & { close: () => void }) {
  const { showToast } = useToast();
  const { stream, error, clear } = useAiStream<Comparison>('/api/ai/inventory/stream', 'Comparison failed');
  const [photos, setPhotos] = useState<File[]>([]);
  const [review, setReview] = useState<ReturnType<typeof inventoryDiff>>();
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const endpoint = `/api/bins/${bin.id}/inventory`;

  async function analyze(files: File[]) {
    clear();
    setPhotos(files);
    setMessage('');
    try {
      const compressed = await compressPhotosForAi(files);
      if (!mounted.current) return;
      setPhotos(compressed);
      const result = await stream(
        buildAiPhotoFormData({
          photos: compressed,
          locationId: bin.location_id,
          previousResult: {
            name: bin.name,
            items: bin.items.map(({ name, quantity }) => ({ name, quantity })),
          },
        }),
      );
      if (!result) {
        setMessage('Could not compare the photos.');
        return;
      }
      const busy = new Set(checkouts?.filter((c) => !c.returned_at).map((c) => c.item_id));
      setReview(inventoryDiff(bin.items, result, busy));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not prepare photos.');
    }
  }

  async function undo(token: string) {
    try {
      await apiFetch(endpoint, { method: 'POST', body: { undo: token } });
      refresh();
      showToast({ message: 'Inventory restored' });
    } catch (err) {
      showToast({ message: err instanceof Error ? err.message : 'Could not undo update' });
    }
  }

  const selected = review?.choices.filter((c) => c.selected) ?? [];
  async function apply() {
    if (!review || saving) return;
    const body = new FormData();
    for (const photo of photos) body.append('photos', photo);
    body.append(
      'patch',
      JSON.stringify({
        items: bin.items,
        photoIds,
        changes: selected.filter((c) => c.id).map(({ id, quantity }) => ({ id, quantity })),
        add: selected.filter((c) => !c.id).map(({ name, quantity }) => ({ name, quantity })),
      }),
    );
    setSaving(true);
    setMessage('');
    try {
      const result = await apiFetch<{ undo: string }>(endpoint, { method: 'POST', body });
      close();
      refresh();
      showToast({
        message: selected.length ? 'Inventory updated' : 'Photos updated',
        duration: 12000,
        action: { label: 'Undo', onClick: () => void undo(result.undo) },
      });
    } catch (err) {
      setSaving(false);
      setMessage(err instanceof Error ? err.message : 'Failed to save inventory');
    }
  }
  if (!photos.length)
    return createPortal(
      <CapturePageBulkGroup inventory={{ onDone: analyze, onCancel: close }} />,
      document.body,
    );
  const failure = error || message;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update inventory</DialogTitle>
          <DialogDescription>
            {bin.name} · {photos.length} {photos.length === 1 ? 'photo' : 'photos'}
          </DialogDescription>
        </DialogHeader>
        {!review && !failure && (
          <output className="flex items-center gap-3 py-5">
            <Loader2 className="size-5 animate-spin" />
            Comparing with your inventory…
          </output>
        )}
        {review && (
          <>
            {!review.choices.length && !review.uncertain.length && <p>Inventory is up to date</p>}
            {review.choices.map((choice, i) => (
              <label
                key={choice.id ?? `new-${choice.name}`}
                className="flex items-center gap-3 py-3 border-b border-[var(--border-flat)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-[var(--accent)]"
                  checked={choice.selected}
                  disabled={saving}
                  onChange={() =>
                    setReview({
                      ...review,
                      choices: review.choices.map((c, j) => (i === j ? { ...c, selected: !c.selected } : c)),
                    })
                  }
                />
                <span className="min-w-0 break-words">
                  {choice.name}
                  <span className="block text-sm text-[var(--text-secondary)]">{choice.label}</span>
                </span>
              </label>
            ))}
            {review.uncertain.length > 0 && (
              <p className="mt-4 text-sm">
                Couldn’t verify · Kept unchanged
                <br />
                {review.uncertain.join(', ')}
              </p>
            )}
            {review.unchanged.length > 0 && (
              <details className="mt-4 text-sm text-[var(--text-secondary)]">
                <summary className="cursor-pointer">Unchanged ({review.unchanged.length})</summary>
                {review.unchanged.join(', ')}
              </details>
            )}
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              Saving replaces the last inventory photos. Other files stay in place.
            </p>
          </>
        )}
        {failure && (
          <p role="alert" className="mt-3 text-[var(--destructive)]">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={close}>
            Cancel
          </Button>
          {review ? (
            <Button disabled={saving} onClick={apply}>
              {saving
                ? 'Saving…'
                : selected.length
                  ? `Apply changes (${selected.length})`
                  : 'Save photos'}
            </Button>
          ) : (
            failure && <Button onClick={() => analyze(photos)}>Retry</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
