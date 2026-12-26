import { ChevronLeft } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AreaPicker } from '@/features/areas/AreaPicker';
import { PhotoDescription } from '@/features/photos/PhotoDescription';
import { CreditCost, visionWeight } from '@/lib/aiCreditCost';
import { useTerminology } from '@/lib/terminology';
import { cn, stickyDialogFooter } from '@/lib/utils';
import { AddMoreTile } from './AddMoreTile';
import { BinStack } from './BinStack';
import { DragGhost } from './DragGhost';
import { useBinSizes } from './photoGridTypes';
import { SplitZone } from './SplitZone';
import type { BulkAddAction, BulkAddState } from './useBulkGroupAdd';
import { usePhotoGridDrag } from './usePhotoGridDrag';

interface PhotoGroupingGridProps {
  aiReady?: boolean;
  canRecord?: boolean;
  state: BulkAddState;
  dispatch: React.Dispatch<BulkAddAction>;
  effectiveMax: number;
  locationId: string | null;
  fileInputRef: React.RefObject<HTMLInputElement>;
  onAddMore: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onContinue: () => void;
  onBackground?: () => void;
  onBack: () => void;
}

export function PhotoGroupingGrid({
  aiReady,
  canRecord = false,
  state,
  dispatch,
  effectiveMax,
  locationId,
  fileInputRef,
  onAddMore,
  onContinue,
  onBackground,
  onBack,
}: PhotoGroupingGridProps) {
  const t = useTerminology();
  const sizes = useBinSizes();
  const [selectedId, setSelectedId] = useState<string>();
  const [voiceBusy, setVoiceBusy] = useState(false);
  const selected = state.groups.find((group) => group.id === selectedId) ?? state.groups[0];
  const tooLong = state.groups.findIndex((group) => (group.description?.length ?? 0) > 5000);
  const totalPhotos = state.groups.reduce((acc, g) => acc + g.photos.length, 0);

  const {
    activeDrag,
    keyboardMove,
    recentlyReceivedId,
    announcement,
    showSplitZone,
    splitZoneActive,
    showKeyboardSplitButton,
    onPhotoPointerDown,
    onPhotoKeyDown,
    onKeyboardSplit,
  } = usePhotoGridDrag({ state, dispatch });

  const handleRemovePhoto = useCallback(
    (photoId: string) => dispatch({ type: 'REMOVE_PHOTO', photoId }),
    [dispatch],
  );

  const isSinglePhoto = totalPhotos === 1;
  let displayIndex = 0;

  return (
    <div className="flex flex-1 flex-col">
      <header className="mb-6 space-y-1">
        <h2 className="text-[17px] font-semibold leading-tight text-[var(--text-primary)]">
          One {t.bin} per stack
        </h2>
        {!keyboardMove && (
          <p className="text-[13px] leading-snug text-[var(--text-secondary)]">
            {isSinglePhoto
              ? `Add more photos to create several ${t.bins} at once.`
              : `Drag photos onto each other to put them in the same ${t.bin}.`}
          </p>
        )}
        {keyboardMove && (
          <p className="text-[13px] leading-snug text-[var(--accent)]">
            Moving photo {keyboardMove.indexLabel}. Press another photo, or{' '}
            <kbd className="rounded border border-[var(--border-flat)] bg-[var(--bg-input)] px-1 text-[11px]">
              Esc
            </kbd>{' '}
            to cancel.
          </p>
        )}
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={onAddMore}
      />

      <fieldset disabled={voiceBusy} className={cn('flex min-w-0 flex-wrap', voiceBusy && 'pointer-events-none')} style={{ gap: sizes.gap }}>
        {state.groups.map((group, gi) => {
          const baseIndex = displayIndex;
          displayIndex += group.photos.length;
          return (
            <BinStack
              key={group.id}
              group={group}
              binNumber={gi + 1}
              sizes={sizes}
              baseDisplayIndex={baseIndex}
              activeDrag={activeDrag}
              keyboardMove={keyboardMove}
              isReceiving={recentlyReceivedId === group.id}
              onPhotoPointerDown={onPhotoPointerDown}
              onPhotoKeyDown={onPhotoKeyDown}
              onRemove={handleRemovePhoto}
            />
          );
        })}
        {totalPhotos < effectiveMax && (
          <AddMoreTile sizes={sizes} onClick={() => fileInputRef.current?.click()} />
        )}
      </fieldset>

      {showKeyboardSplitButton && keyboardMove && (
        <button
          type="button"
          onClick={onKeyboardSplit}
          className="mt-4 self-start rounded-[var(--radius-md)] border border-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--accent)] transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
        >
          Move photo {keyboardMove.indexLabel} to a new {t.bin}
        </button>
      )}

      <SplitZone visible={showSplitZone} active={splitZoneActive} />

      {aiReady && selected && (
        <div className="mt-4 space-y-2">
          {state.groups.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {state.groups.map((group, index) => (
                <Button
                  type="button"
                  key={group.id}
                  variant={selected.id === group.id ? 'default' : 'outline'}
                  aria-pressed={selected.id === group.id}
                  disabled={voiceBusy}
                  onClick={() => setSelectedId(group.id)}
                  className="shrink-0 gap-2 px-2"
                >
                  <img src={group.photos[0].previewUrl} alt="" className="size-7 rounded object-cover" />
                  {t.Bin} {index + 1}{group.description?.trim() ? ' ✓' : ''}
                </Button>
              ))}
            </div>
          )}
          <PhotoDescription
            key={selected.id}
            label={`Describe ${t.bin} ${state.groups.indexOf(selected) + 1} (optional)`}
            value={selected.description ?? ''}
            placeholder="The spare chargers are underneath."
            canRecord={canRecord}
            onBusyChange={setVoiceBusy}
            onChange={(description) => {
              dispatch({ type: 'CLEAR_LAST_TOGGLE' });
              dispatch({ type: 'UPDATE_GROUP', id: selected.id, changes: { description, status: 'pending' } });
            }}
          />
          {tooLong >= 0 && (
            <p role="alert">Shorten the combined description for {t.bin} {tooLong + 1} to 5,000 characters.</p>
          )}
        </div>
      )}

      <div className="mt-6 mb-6 space-y-2">
        <Label className="text-[13px] font-medium text-[var(--text-primary)]">
          {t.Area}
          <span className="ml-1 text-[12px] font-normal text-[var(--text-tertiary)]">· optional</span>
        </Label>
        <AreaPicker
          locationId={locationId ?? undefined}
          value={state.sharedAreaId}
          onChange={(areaId) => dispatch({ type: 'SET_SHARED_AREA', areaId })}
        />
      </div>

      {onBackground && (
        <div className="mb-3 space-y-1 text-center">
          <Button variant="ai" className="min-h-11 w-full whitespace-normal" disabled={!selected || voiceBusy || tooLong >= 0}
            onClick={onBackground}>
            Save &amp; analyze in background
          </Button>
          <p className="text-xs text-[var(--text-secondary)]">
            AI will fill {state.groups.length} {state.groups.length === 1 ? t.bin : t.bins} from photos and descriptions.
            {' '}<CreditCost cost={state.groups.reduce((sum, group) => sum + visionWeight(group.photos.length), 0)} />
          </p>
        </div>
      )}
      <div className={cn('row-spread', stickyDialogFooter)}>
        <Button variant="ghost" disabled={voiceBusy} onClick={onBack}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        <Button onClick={onContinue} disabled={!selected || voiceBusy || (aiReady && tooLong >= 0)}>
          Continue
        </Button>
      </div>

      <output aria-live="polite" className="sr-only">
        {announcement}
      </output>

      {activeDrag && <DragGhost drag={activeDrag} sizes={sizes} />}
    </div>
  );
}
