import {
  ArrowRightLeft,
  Camera,
  Check,
  CheckCircle2,
  CircleHelp,
  Loader2,
  Plus,
  ScanEye,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { useAiStream } from '@/features/ai/useAiStream';
import { CapturePageBulkGroup } from '@/features/capture/CapturePageBulkGroup';
import { buildAiPhotoFormData, compressPhotosForAi } from '@/features/photos/aiPhotoFormData';
import { compressBlobImage } from '@/features/photos/compressImage';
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
      <Button className="mb-3 gap-2" variant="outline" onClick={() => setSnapshot(props)}>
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
  const [adding, setAdding] = useState(false);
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
    setAdding(false);
    setReview(undefined);
    clear();
    setPhotos(files);
    setMessage('');
    try {
      const compressed = await compressPhotosForAi(files);
      if (!mounted.current) return;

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
      const next = inventoryDiff(bin.items, result, busy);
      for (const choice of next.choices) {
        const prior = review?.choices.find(
          (c) => c.id === choice.id && c.name === choice.name && c.quantity === choice.quantity,
        );
        if (prior) choice.selected = prior.selected;
      }
      setReview(next);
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

    body.append(
      'patch',
      JSON.stringify({
        items: bin.items,
        photoIds,
        review: review.evidence,
        changes: selected.filter((c) => c.id).map(({ id, quantity }) => ({ id, quantity })),
        add: selected.filter((c) => !c.id).map(({ name, quantity }) => ({ name, quantity })),
      }),
    );
    setSaving(true);
    setMessage('');
    try {
      // Prepare storage copies directly from the originals, never from an AI preview.
      for (const photo of photos) {
        const image = await compressBlobImage(photo, {
          maxDimension: 2048,
          quality: 0.93,
          outputType: 'image/webp',
          keepIfWithinBounds: true,
        });
        body.append('photos', image, photo.name);
      }
      const result = await apiFetch<{ undo: string }>(endpoint, { method: 'POST', body });
      close();
      refresh();
      showToast({
        message: 'Inventory saved',
        duration: 12000,
        action: { label: 'Undo', onClick: () => void undo(result.undo) },
      });
    } catch (err) {
      setSaving(false);
      setMessage(err instanceof Error ? err.message : 'Failed to save inventory');
    }
  }
  if (!photos.length || adding)
    return createPortal(
      <CapturePageBulkGroup
        inventory={{
          existing: photos.length,
          onDone: (files) => analyze([...photos, ...files]),
          onCancel: adding ? () => setAdding(false) : close,
        }}
      />,
      document.body,
    );
  const failure = error || message;
  const partial = review?.evidence.coverage === 'partial';
  const removed = selected.filter((c) => c.id && c.quantity === null).length;
  const added = selected.filter((c) => !c.id).length;
  const counts = selected.length - removed - added;
  const groups = [
    {
      title: 'New items',
      icon: Plus,
      options: ['Skip', 'Add'],
      choices: review?.choices.filter((c) => !c.id),
    },
    {
      title: 'Quantity changed',
      icon: ArrowRightLeft,
      options: ['Keep', 'Update'],
      choices: review?.choices.filter((c) => c.id && c.quantity !== null),
    },
    {
      title: 'Likely matches',
      icon: ScanEye,
      options: ['Keep', 'Remove'],
      choices: review?.choices.filter((c) => c.likelihood === 'probable'),
    },
    {
      title: 'Possible matches',
      icon: CircleHelp,
      options: ['Keep', 'Remove'],
      choices: review?.choices.filter((c) => c.likelihood === 'possible'),
    },
    {
      title: 'Not confirmed',
      icon: CircleHelp,
      options: ['Keep', 'Remove'],
      choices: review?.choices.filter((c) => c.id && c.quantity === null && !c.likelihood),
    },
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <DialogContent flush className="!max-h-[90dvh] sm:!max-h-[85vh]">
        <div className="shrink-0 px-5 pt-5 pb-3 pr-14">
          <DialogTitle>Inventory review</DialogTitle>
          <DialogDescription className="truncate">{bin.name}</DialogDescription>
        </div>
        <div className="overflow-y-auto min-h-0 px-5 pb-4">
          <div className="flex items-center gap-2 overflow-x-auto py-1">
            {photos.map((file) => (
              <Preview key={file.name + photos.indexOf(file)} file={file} />
            ))}
            {photos.length < 5 && (review || failure) && (
              <Button
                disabled={saving}
                variant="outline"
                className="shrink-0 gap-2"
                onClick={() => setAdding(true)}
              >
                <Camera className="size-4" />
                Add photo
              </Button>
            )}
          </div>
          {!review && !failure && (
            <output className="flex items-center gap-3 py-5">
              <Loader2 className="size-5 animate-spin" />
              Identifying contents and comparing items…
            </output>
          )}
          {review && (
            <>
              <div className="mt-3 flex items-start gap-2.5 rounded-[var(--radius-sm)] p-3 bg-[var(--bg-input)] text-sm">
                <ScanEye className="size-5 shrink-0 text-[var(--accent)]" />
                <div>
                  <strong>{partial ? 'Partial view' : 'Full view'}</strong>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    {partial
                      ? 'Unseen items get ½ point for this review. At 3 points they move to Possibly missing.'
                      : 'Unseen items get 1 point for this review. At 3 points they move to Possibly missing.'}
                  </p>
                </div>
              </div>
              {groups.map(({ title, icon: Icon, choices, options }) =>
                choices?.length ? (
                  <section key={title} className="mt-5">
                    <h3 className="flex items-center gap-2 font-semibold">
                      <Icon className="size-4" />
                      {title} ({choices.length})
                    </h3>
                    {title === 'Likely matches' && (
                      <p className="text-sm text-[var(--text-secondary)] mt-1">
                        Subtracts 1 point. No quantity changes.
                      </p>
                    )}
                    {title === 'Possible matches' && (
                      <p className="text-sm text-[var(--text-secondary)] mt-1">No change to the score.</p>
                    )}
                    {title === 'Not confirmed' && (
                      <p className="text-sm text-[var(--text-secondary)] mt-1">
                        Only items marked Remove will be deleted.
                      </p>
                    )}
                    {choices.map((choice) => (
                      <div
                        key={choice.id ?? choice.name}
                        className="py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex-1 min-w-[9rem] break-words text-[15px]">
                          {choice.name}
                          {choice.evidence && (
                            <p className="text-sm text-[var(--text-secondary)]">{choice.evidence}</p>
                          )}
                          {choice.label && (
                            <div className="text-sm text-[var(--text-secondary)]">{choice.label}</div>
                          )}
                        </div>
                        <div className="inline-flex p-1 rounded-[var(--radius-sm)] bg-[var(--bg-input)]">
                          {options.map((label, j) => {
                            const active = choice.selected === Boolean(j);
                            return (
                              <button
                                type="button"
                                key={label}
                                aria-label={`${label} ${choice.name}`}
                                aria-pressed={active}
                                disabled={saving}
                                className={
                                  'flex items-center justify-center gap-1 min-h-10 rounded-[var(--radius-sm)] px-3 text-sm font-medium ' +
                                  (active
                                    ? label === 'Remove'
                                      ? 'bg-[var(--destructive)] text-white'
                                      : 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                                    : 'text-[var(--text-secondary)]')
                                }
                                onClick={() =>
                                  setReview({
                                    ...review,
                                    choices: review.choices.map((c) =>
                                      c === choice ? { ...c, selected: Boolean(j) } : c,
                                    ),
                                  })
                                }
                              >
                                {active && <Check className="size-3.5" />}
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </section>
                ) : null,
              )}
              {review.unchanged.length > 0 && (
                <details className="mt-5" open={review.unchanged.length <= 4}>
                  <summary className="cursor-pointer font-semibold">
                    Confirmed ({review.unchanged.length})
                  </summary>
                  {review.unchanged.map(({ id, name, evidence }) => (
                    <div key={id} className="flex items-center gap-2 pt-2 text-sm">
                      <CheckCircle2 className="size-4 shrink-0 text-[var(--accent)]" />
                      <span>
                        {name}
                        {evidence && (
                          <span className="block text-xs text-[var(--text-secondary)]">{evidence}</span>
                        )}
                      </span>
                    </div>
                  ))}
                </details>
              )}
              {!!review.checked.length && (
                <p className="text-sm mt-4">Checked out · {review.checked.join(', ')}</p>
              )}
              {!bin.items.length && !review.choices.length && (
                <p className="mt-4">No items identified. Try another angle.</p>
              )}
            </>
          )}
          {failure && (
            <p role="alert" className="mt-3 text-[var(--destructive)]">
              {failure}
            </p>
          )}
        </div>
        <div className="shrink-0 border-t border-[var(--border-flat)] px-5 pt-3 pb-[calc(16px+var(--safe-bottom))]">
          {review && (
            <div aria-live="polite" className="text-center text-sm mb-3">
              <strong>
                {bin.items.length} {bin.items.length === 1 ? 'item' : 'items'} before →{' '}
                {bin.items.length + added - removed} after
              </strong>
              <div className="text-[var(--text-secondary)]">
                {selected.length
                  ? `${added} added · ${removed} removed · ${counts} quantities changed`
                  : 'No items added, removed or changed'}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={saving} onClick={close}>
              Cancel
            </Button>
            {review ? (
              <Button className="flex-1" disabled={saving} onClick={apply}>
                {saving ? 'Saving…' : 'Save inventory'}
              </Button>
            ) : (
              failure && (
                <Button className="flex-1" onClick={() => analyze(photos)}>
                  Retry
                </Button>
              )
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return (
    <img
      src={url || undefined}
      alt="Inventory capture"
      className="size-14 shrink-0 rounded-[var(--radius-sm)] object-cover"
    />
  );
}
