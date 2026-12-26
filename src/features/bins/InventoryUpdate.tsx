import {
  ArrowRightLeft,
  Camera,
  Check,
  CheckCircle2,
  CircleHelp,
  Loader2,
  Minus,
  Plus,
  ScanEye,
  TextCursorInput,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { MAX_AI_PHOTOS } from '@/features/ai/aiConstants';
import { useAiStream } from '@/features/ai/useAiStream';
import { CapturePageBulkGroup } from '@/features/capture/CapturePageBulkGroup';
import { buildAiPhotoFormData, compressPhotosForAi } from '@/features/photos/aiPhotoFormData';
import { compressBlobImage } from '@/features/photos/compressImage';
import { PhotoDescription } from '@/features/photos/PhotoDescription';
import { notifyPhotosChanged } from '@/features/photos/usePhotos';
import { apiFetch } from '@/lib/api';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { cn, focusRing } from '@/lib/utils';
import type { Bin, ItemCheckout } from '@/types';
import { type Comparison, type InventoryChoice, inventoryDiff } from './inventoryDiff';
import { notifyBinsChanged } from './useBins';

type Props = { bin: Bin; photoIds: string[]; checkouts?: ItemCheckout[]; canRecord?: boolean };

// For existing items a null quantity is a deletion, never an empty numeric input.
function reviewedQuantity(choice: InventoryChoice): number | null | undefined {
  const value = choice.quantityInput;
  if (value === undefined) return choice.quantity;
  if (!choice.id && value === '') return null;
  return /^\d{1,6}$/.test(value) && Number(value) > 0 ? Number(value) : undefined;
}

function refresh() {
  notifyBinsChanged();
  notifyPhotosChanged();
}

export function InventoryUpdate(props: Props) {
  const [snapshot, setSnapshot] = useState<(Props & { describe: boolean }) | null>(null);
  return (
    <>
      <div className="mb-2 grid grid-cols-2 gap-2 sm:mb-3 sm:flex sm:flex-wrap">
        <Button
          aria-label="Bestand aktualisieren"
          className="min-w-0 gap-1.5 px-2 text-[14px] sm:flex-auto sm:gap-2 sm:px-5 sm:text-[15px]"
          variant="outline"
          onClick={() => setSnapshot({ ...props, describe: false })}
        >
          <Camera className="size-4 shrink-0" />
          <span className="sm:hidden">Foto-Update</span>
          <span className="hidden sm:inline">Bestand aktualisieren</span>
        </Button>
        <Button
          aria-label="Änderungen beschreiben"
          className="min-w-0 gap-1.5 px-2 text-[14px] sm:flex-auto sm:gap-2 sm:px-5 sm:text-[15px]"
          variant="outline"
          onClick={() => setSnapshot({ ...props, describe: true })}
        >
          <TextCursorInput className="size-4 shrink-0" />
          <span className="sm:hidden">Beschreiben</span>
          <span className="hidden sm:inline">Änderungen beschreiben</span>
        </Button>
      </div>
      {snapshot && <InventorySession {...snapshot} close={() => setSnapshot(null)} />}
    </>
  );
}

function InventorySession(props: Props & { describe: boolean; close: () => void }) {
  const { describe, close } = props;
  const [snapshot, setSnapshot] = useState<Props>(props);
  const { bin, photoIds } = snapshot;
  const [conflict, setConflict] = useState(false);
  const { showToast } = useToast();
  const { stream, error, clear, cancel } = useAiStream<Comparison>(
    '/api/ai/inventory/stream',
    'Vergleich fehlgeschlagen',
  );
  const [camera, setCamera] = useState(!describe);
  const [editing, setEditing] = useState(describe);
  const [description, setDescription] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [lastDescription, setLastDescription] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (editing && !camera && !props.canRecord) field.current?.focus();
  }, [editing, camera, props.canRecord]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [review, setReview] = useState<ReturnType<typeof inventoryDiff>>();
  const previousChoices = useRef<ReturnType<typeof inventoryDiff>['choices']>([]);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  const requestId = useRef(0);
  const photoIdsByFile = useRef(new WeakMap<File, number>());
  const nextPhotoId = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const dirty =
    voiceBusy || photos.length > 0 || description.trim().length > 0 || review !== undefined;
  useWarnOnUnload(dirty);
  const endpoint = `/api/bins/${bin.id}/inventory`;

  function invalidateAnalysis() {
    requestId.current += 1;
    cancel();
    clear();
  }

  function photoKey(file: File) {
    let id = photoIdsByFile.current.get(file);
    if (id === undefined) {
      id = nextPhotoId.current++;
      photoIdsByFile.current.set(file, id);
    }
    return id;
  }

  function removePhoto(index: number) {
    if (saving) return;
    invalidateAnalysis();
    if (review) previousChoices.current = review.choices;
    setReview(undefined);
    setMessage('');
    setPhotos(photos.filter((_, i) => i !== index));
    setEditing(true);
  }

  async function analyze(files: File[]) {
    invalidateAnalysis();
    const id = requestId.current;
    setCamera(false);
    setEditing(false);
    if (review) previousChoices.current = review.choices;
    setReview(undefined);
    setPhotos(files);
    setMessage('');
    try {
      let current = snapshot;
      if (conflict) {
        const [latest, gallery, loans] = await Promise.all([
          apiFetch<Bin>(`/api/bins/${bin.id}`),
          apiFetch<{ results: { id: string }[] }>(`/api/photos?bin_id=${encodeURIComponent(bin.id)}`),
          apiFetch<{ results: ItemCheckout[] }>(`/api/bins/${bin.id}/checkouts`),
        ]);
        if (!mounted.current || id !== requestId.current) return;
        current = { bin: latest, photoIds: gallery.results.map((photo) => photo.id), checkouts: loans.results };
        setSnapshot(current);
        setConflict(false);
      }
      const compressed = await compressPhotosForAi(files);
      if (!mounted.current || id !== requestId.current) return;

      const form = buildAiPhotoFormData({
        photos: compressed,
        locationId: current.bin.location_id,
        previousResult: {
          name: current.bin.name,
          items: current.bin.items.map(({ name, quantity }) => ({ name, quantity })),
        },
      });
      if (description.trim()) form.append('description', description.trim());
      const result = await stream(form);
      if (!mounted.current || id !== requestId.current) return;
      if (!result) {
        setMessage('Bestand konnte nicht geprüft werden.');
        return;
      }
      const busy = new Set(current.checkouts?.filter((c) => !c.returned_at).map((c) => c.item_id));
      const next = inventoryDiff(current.bin.items, result, busy, !files.length);
      for (const choice of next.choices) {
        const prior = previousChoices.current.find(
          (c) => c.id === choice.id && c.name === choice.name && c.quantity === choice.quantity,
        );
        if (prior && description === lastDescription && prior.removal === choice.removal && (!conflict || !prior.selected)) {
          choice.selected = prior.selected;
          choice.quantityInput = prior.quantityInput;
        }
      }
      setLastDescription(description);
      setReview(next);
    } catch (err) {
      if (!mounted.current || id !== requestId.current) return;
      setMessage(err instanceof Error ? err.message : 'Fotos konnten nicht vorbereitet werden.');
    }
  }

  async function undo(token: string) {
    try {
      await apiFetch(endpoint, { method: 'POST', body: { undo: token } });
      refresh();
      showToast({ message: 'Bestand wiederhergestellt' });
    } catch (err) {
      showToast({ message: err instanceof Error ? err.message : 'Änderung konnte nicht rückgängig gemacht werden' });
    }
  }

  function updateChoice(choice: InventoryChoice, edit: Partial<InventoryChoice>) {
    if (!review) return;
    setReview({ ...review, choices: review.choices.map((c) => c === choice ? { ...c, ...edit } : c) });
  }

  const selected = review?.choices.filter((c) => c.selected) ?? [];
  const invalidQuantity = selected.some((choice) => reviewedQuantity(choice) === undefined);
  async function apply() {
    if (!review || saving || invalidQuantity) return;
    const body = new FormData();

    body.append(
      'patch',
      JSON.stringify({
        items: bin.items,
        photoIds,
        review: photos.length ? review.evidence : undefined,
        changes: selected.filter((c) => c.id).map((c) => ({ id: c.id, quantity: reviewedQuantity(c) })),
        add: selected.filter((c) => !c.id).map((c) => ({ name: c.name, quantity: reviewedQuantity(c) })),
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
        message: 'Bestand gespeichert',
        duration: 12000,
        action: { label: 'Rückgängig', onClick: () => void undo(result.undo) },
      });
    } catch (err) {
      setSaving(false);
      if (err instanceof Error && 'status' in err && err.status === 409) {
        setConflict(true);
        setMessage('Bestand geändert. Deine Fotos und Texte sind noch da. Prüfe den aktuellen Bestand, bevor du speicherst.');
        return;
      }
      setMessage(err instanceof Error ? err.message : 'Bestand konnte nicht gespeichert werden');
    }
  }
  function requestClose() {
    if (saving) return;
    if (dirty && !window.confirm?.('Nicht gespeicherte Bestandsänderungen verwerfen?')) return;
    close();
  }
  if (camera)
    return createPortal(
      <CapturePageBulkGroup
        inventory={{
          existing: photos.length,
          allowDescription: !editing,
          onDone: (files, addDescription) => {
            const all = [...photos, ...files];
            if (!editing && !addDescription) return analyze(all);
            if (addDescription) {
              invalidateAnalysis();
              setEditing(true);
            }
            setPhotos(all);
            setCamera(false);
          },
          onCancel: editing || dirty ? () => setCamera(false) : close,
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
      title: 'Neue Gegenstände',
      icon: Plus,
      options: ['Überspringen', 'Hinzufügen'],
      choices: review?.choices.filter((c) => !c.id),
    },
    {
      title: 'Menge geändert',
      icon: ArrowRightLeft,
      options: ['Behalten', 'Aktualisieren'],
      choices: review?.choices.filter((c) => c.id && c.quantity !== null),
    },
    {
      title: 'Vorgeschlagene Entfernungen',
      icon: Minus,
      options: ['Behalten', 'Entfernen'],
      choices: review?.choices.filter((c) => c.removal),
    },
    {
      title: 'Wahrscheinliche Treffer',
      icon: ScanEye,
      options: ['Behalten', 'Entfernen'],
      choices: review?.choices.filter((c) => c.likelihood === 'probable'),
    },
    {
      title: 'Mögliche Treffer',
      icon: CircleHelp,
      options: ['Behalten', 'Entfernen'],
      choices: review?.choices.filter((c) => c.likelihood === 'possible'),
    },
    {
      title: 'Nicht bestätigt',
      icon: CircleHelp,
      options: ['Behalten', 'Entfernen'],
      choices: review?.choices.filter((c) => c.id && c.quantity === null && !c.likelihood && !c.removal),
    },
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <DialogContent flush className="!max-h-[90dvh] sm:!max-h-[85vh]">
        <div className="shrink-0 px-5 pt-5 pb-3 pr-14">
          <DialogTitle>{editing ? 'Änderungen beschreiben' : 'Bestandsprüfung'}</DialogTitle>
          <DialogDescription className="truncate">{bin.name}</DialogDescription>
        </div>
        <div className="overflow-y-auto min-h-0 px-5 pb-4">
          {editing && (
            <PhotoDescription
              inputRef={field}
              initialFocus={!props.canRecord}
              label="Bestandsänderungen"
              maxLength={4000}
              placeholder="Der Bohrer liegt unter den Kabeln. Die Handschuhe gehören nicht hierher."
              value={description}
              onChange={setDescription}
              canRecord={!!props.canRecord}
              onBusyChange={setVoiceBusy}
            />
          )}
          <div className="flex flex-wrap items-center gap-2 py-1">
            {photos.map((file, index) => (
              <Preview
                key={photoKey(file)}
                file={file}
                index={index}
                disabled={saving || voiceBusy}
                onRemove={() => removePhoto(index)}
              />
            ))}
            {photos.length < MAX_AI_PHOTOS && (editing || review || failure) && (
              <Button
                disabled={saving || voiceBusy}
                variant="outline"
                className="shrink-0 gap-2"
                onClick={() => setCamera(true)}
              >
                <Camera className="size-4" />
                Foto hinzufügen
              </Button>
            )}
          </div>
          {!editing && (review || failure) && (
            <Button
              variant="outline"
              className="mt-1 gap-2"
              disabled={saving}
              onClick={() => {
                invalidateAnalysis();
                setMessage('');
                setEditing(true);
              }}
            >
              <TextCursorInput className="size-4" />
              {description.trim() ? 'Beschreibung bearbeiten' : 'Änderungen beschreiben'}
            </Button>
          )}
          {!editing && description.trim() && (
            <p className="mt-2 text-sm break-words whitespace-pre-wrap">{description}</p>
          )}
          {!editing && !review && !failure && (
            <output className="flex items-center gap-3 py-5">
              <Loader2 className="size-5 animate-spin" />
              Inhalt wird erkannt und Gegenstände werden verglichen…
            </output>
          )}
          {!editing && review && (
            <>
              {photos.length > 0 && (
                <div className="mt-3 flex items-start gap-2.5 rounded-[var(--radius-sm)] p-3 bg-[var(--bg-input)] text-sm">
                  <ScanEye className="size-5 shrink-0 text-[var(--accent)]" />
                  <div>
                    <strong>{partial ? 'Teilansicht' : 'Vollansicht'}</strong>
                    <p className="mt-1 text-[var(--text-secondary)]">
                      {partial
                        ? 'Nicht gesehene Gegenstände erhalten für diese Prüfung ½ Punkt. Bei 3 Punkten wandern sie zu „Möglicherweise fehlend“.'
                        : 'Nicht gesehene Gegenstände erhalten für diese Prüfung 1 Punkt. Bei 3 Punkten wandern sie zu „Möglicherweise fehlend“.'}
                    </p>
                  </div>
                </div>
              )}
              {!photos.length && !review.choices.length && (
                <p className="mt-3">Keine Änderungen gefunden. Bearbeite deine Beschreibung und versuche es erneut.</p>
              )}
              {groups.map(({ title, icon: Icon, choices, options }) =>
                choices?.length ? (
                  <section key={title} className="mt-5">
                    <h3 className="flex items-center gap-2 font-semibold">
                      <Icon className="size-4" />
                      {title} ({choices.length})
                    </h3>
                    {title === 'Wahrscheinliche Treffer' && (
                      <p className="text-sm text-[var(--text-secondary)] mt-1">
                        Zieht 1 Punkt ab. Keine Mengenänderungen.
                      </p>
                    )}
                    {title === 'Mögliche Treffer' && (
                      <p className="text-sm text-[var(--text-secondary)] mt-1">Keine Änderung des Punktestands.</p>
                    )}
                    {title === 'Nicht bestätigt' && (
                      <p className="text-sm text-[var(--text-secondary)] mt-1">
                        Nur Gegenstände, die auf Entfernen gesetzt sind, werden gelöscht.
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
                          {choice.selected && (!choice.id || choice.quantity !== null) ? (
                            <label className="mt-1 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                              {choice.id ? `${choice.previousQuantity ?? '—'} →` : 'Menge'}
                              <input
                                aria-label={`Menge für ${choice.name}`}
                                aria-invalid={reviewedQuantity(choice) === undefined}
                                inputMode="numeric"
                                placeholder="—"
                                disabled={saving}
                                value={choice.quantityInput ?? choice.quantity ?? ''}
                                onChange={(event) => updateChoice(choice, { quantityInput: event.target.value })}
                                className={cn('h-11 w-24 rounded-[var(--radius-sm)] border border-[var(--border-flat)] bg-[var(--bg-input)] px-2 text-base tabular-nums text-[var(--text-primary)] aria-invalid:border-[var(--destructive)]', focusRing)}
                              />
                            </label>
                          ) : choice.label && (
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
                                    ? label === 'Entfernen'
                                      ? 'bg-[var(--destructive)] text-white'
                                      : 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                                    : 'text-[var(--text-secondary)]')
                                }
                                onClick={() => updateChoice(choice, { selected: Boolean(j) })}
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
                    Bestätigt ({review.unchanged.length})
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
                <p className="text-sm mt-4">Ausgeliehen · {review.checked.join(', ')}</p>
              )}
              {photos.length > 0 && !bin.items.length && !review.choices.length && (
                <p className="mt-4">Keine Gegenstände erkannt. Versuche einen anderen Winkel.</p>
              )}
            </>
          )}
        </div>
        <div className="shrink-0 border-t border-[var(--border-flat)] px-5 pt-3 pb-[calc(16px+var(--safe-bottom))]">
          {!editing && review && (
            <div aria-live="polite" className="text-center text-sm mb-3">
              <strong>
                {bin.items.length} {bin.items.length === 1 ? 'Gegenstand' : 'Gegenstände'} vorher →{' '}
                {bin.items.length + added - removed} danach
              </strong>
              <div className="text-[var(--text-secondary)]">
                {selected.length
                  ? `${added} hinzugefügt · ${removed} entfernt · ${counts} Mengen geändert`
                  : 'Keine Änderungen an Gegenständen'}
              </div>
              {photos.length > 0 && (
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Beim Speichern werden Bestandsfotos ersetzt und Gegenstandsstatus aktualisiert.
                </p>
              )}
            </div>
          )}
          {!editing && invalidQuantity && (
            <p role="alert" className="mb-2 text-sm text-[var(--destructive)]">
              Gib eine ganze Zahl von 1 bis 999999 ein oder überspringe die Änderung.
            </p>
          )}
          {failure && (
            <p role="alert" className="mb-2 text-sm text-[var(--destructive)]">
              {failure}
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={saving} onClick={requestClose}>
              Abbrechen
            </Button>
            {editing ? (
              <Button
                className="flex-1"
                disabled={voiceBusy || (!description.trim() && !photos.length)}
                onClick={() => analyze(photos)}
              >
                Änderungen prüfen
              </Button>
            ) : conflict && review ? (
              <Button className="flex-1" onClick={() => analyze(photos)}>Aktualisieren &amp; prüfen</Button>
            ) : review ? (
              <Button
                className="flex-1"
                disabled={saving || invalidQuantity || (!photos.length && !selected.length)}
                onClick={apply}
              >
                {saving ? 'Speichern…' : 'Bestand speichern'}
              </Button>
            ) : (
              failure && (
                <Button className="flex-1" onClick={() => analyze(photos)}>
                  Erneut versuchen
                </Button>
              )
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Preview({
  file,
  index,
  disabled,
  onRemove,
}: {
  file: File;
  index: number;
  disabled: boolean;
  onRemove: () => void;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return (
    <div className="relative size-14 shrink-0">
      <img
        src={url || undefined}
        alt="Bestandsaufnahme"
        className="size-full rounded-[var(--radius-sm)] object-cover"
      />
      <button
        type="button"
        aria-label={`Foto ${index + 1} entfernen`}
        disabled={disabled}
        onClick={onRemove}
        className={cn(
          focusRing,
          'absolute right-1 top-1 flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--overlay-button)] text-white transition-colors hover:bg-[var(--overlay-button-hover)] hover:text-[var(--destructive)] disabled:pointer-events-none disabled:opacity-50',
        )}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
