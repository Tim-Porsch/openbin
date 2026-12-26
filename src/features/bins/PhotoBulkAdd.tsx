import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CreatedBinInfo } from '@/features/bins/BinCreateSuccess';
import { BinCreateSuccess } from '@/features/bins/BinCreateSuccess';
import { addBin, notifyBinsChanged } from '@/features/bins/useBins';
import { GroupReviewStep } from '@/features/bulk-add/GroupReviewStep';
import { GroupSummaryStep } from '@/features/bulk-add/GroupSummaryStep';
import { PhotoGroupingGrid } from '@/features/bulk-add/PhotoGroupingGrid';
import {
  type BulkAddState,
  bulkAddReducer,
  computeFlowProgress,
  createGroupFromPhoto,
  createPhoto,
  type Group,
  initialState,
  type Photo,
} from '@/features/bulk-add/useBulkGroupAdd';
import { useAuth } from '@/lib/auth';
import { binItemsToPayload } from '@/lib/itemQuantities';
import { useTerminology } from '@/lib/terminology';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { cn } from '@/lib/utils';
import type { AiSettings } from '@/types';
import { type BackgroundRequest, backgroundRequest, queueAnalysis, uploadBinPhotos } from './createBinWithPhotos';

const DEMO_MAX_PHOTOS = 3;

function FlowProgress({ state }: { state: BulkAddState }) {
  const { dots, label, currentIndex, total, isAnalyzing } = computeFlowProgress(state);
  return (
    <div className="flex items-center justify-end gap-2">
      <span
        className={cn(
          'font-mono text-[11px] uppercase tracking-wider transition-colors duration-200 ease-out',
          isAnalyzing ? 'text-[var(--ai-accent)]' : 'text-[var(--text-tertiary)]',
        )}
      >
        {label}
      </span>
      {/* biome-ignore lint/a11y/useSemanticElements: role=group is the right ARIA match for an inline labeled grouping of related visuals */}
      <span
        role="group"
        aria-label={`Schritt ${currentIndex + 1} von ${total}: ${label}`}
        className="inline-flex items-center gap-1"
      >
        {dots.map((d) => (
          <span
            key={d.key}
            aria-hidden="true"
            className={cn(
              'h-1.5 rounded-full transition-[width,background-color] duration-200 ease-out',
              d.state === 'current' ? 'w-[18px]' : 'w-1.5',
              d.state === 'current' && !isAnalyzing && 'bg-[var(--accent)]',
              d.state === 'current' && isAnalyzing && 'bg-[var(--ai-accent)] ai-thinking-pulse',
              d.state === 'done' && 'bg-[var(--accent)]',
              d.state === 'pending' && 'bg-[var(--text-quaternary)]',
            )}
          />
        ))}
      </span>
    </div>
  );
}

interface PhotoBulkAddProps {
  initialPhotos: File[];
  initialGroups?: number[] | null;
  aiSettings: AiSettings | null;
  aiReady: boolean;
  canRecord: boolean;
  standalonePage?: boolean;
  onSaving?: (saving: boolean) => void;
  /** Called when the wizard fully exits (success → "Close", or user dismiss). Caller navigates away. */
  onComplete: () => void;
  /** Called when the user wants to drop back to the single-bin form (cancel, or "Create another" after success). */
  onExitToForm: () => void;
  /** Portal target for the flow progress indicator (e.g. dialog title bar). Falls back to inline when null. */
  headerToolbarTarget?: HTMLElement | null;
}

export function initBulkAddStateFromFiles(
  files: File[],
  groupIds: number[] | null | undefined,
): BulkAddState {
  if (!groupIds || groupIds.length === 0 || groupIds.length !== files.length) {
    return {
      ...initialState,
      groups: files.map((f) => createGroupFromPhoto(createPhoto(f), null)),
    };
  }
  const buckets = new Map<number, Photo[]>();
  const order: number[] = [];
  for (let i = 0; i < files.length; i++) {
    const gid = groupIds[i];
    const photo = createPhoto(files[i]);
    let bucket = buckets.get(gid);
    if (!bucket) {
      bucket = [];
      buckets.set(gid, bucket);
      order.push(gid);
    }
    bucket.push(photo);
  }
  const groups: Group[] = order.map((gid) => {
    const photos = buckets.get(gid) ?? [];
    return {
      ...createGroupFromPhoto(photos[0], null),
      photos,
    };
  });
  return { ...initialState, groups };
}

export function PhotoBulkAdd({
  initialPhotos,
  initialGroups,
  aiSettings,
  aiReady,
  canRecord,
  standalonePage,
  onSaving,
  onComplete,
  onExitToForm,
  headerToolbarTarget,
}: PhotoBulkAddProps) {
  const t = useTerminology();
  const { activeLocationId, demoMode: isDemo } = useAuth();
  const [state, dispatch] = useReducer(
    bulkAddReducer,
    { files: initialPhotos, groups: initialGroups ?? null },
    ({ files, groups }) => initBulkAddStateFromFiles(files, groups),
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hadPhotos = useRef(initialPhotos.length > 0);
  const [successBins, setSuccessBins] = useState<CreatedBinInfo[] | null>(null);
  const background = useRef(new Map<string, BackgroundRequest>());

  // Per-bin cap of 5 photos is enforced in the reducer; total upload count is unlimited (demo mode aside)
  const effectiveMax = isDemo ? DEMO_MAX_PHOTOS : Number.POSITIVE_INFINITY;
  const totalPhotos = state.groups.reduce((acc, g) => acc + g.photos.length, 0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: cleanup-only effect
  useEffect(() => {
    return () => {
      for (const g of state.groups) {
        for (const p of g.photos) URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, []);

  // Auto-back when all photos removed in group step
  useEffect(() => {
    if (totalPhotos > 0) hadPhotos.current = true;
    if (state.step === 'group' && hadPhotos.current && totalPhotos === 0) {
      onExitToForm();
    }
  }, [totalPhotos, state.step, onExitToForm]);

  // Single-bin shortcut bypasses the summary step, so the user has nowhere to
  // see the retry affordance when their lone create fails. Fall back to summary.
  const hasFailures = state.groups.some((g) => g.status === 'failed');
  useWarnOnUnload(state.isCreating || hasFailures);
  useEffect(() => {
    if (state.step === 'review' && !state.isCreating && hasFailures) {
      dispatch({ type: 'GO_TO_SUMMARY' });
    }
  }, [state.step, state.isCreating, hasFailures]);

  function handleAddMore(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remaining = effectiveMax - totalPhotos;
    const newFiles = Array.from(files).slice(0, remaining);
    if (newFiles.length === 0) return;
    dispatch({ type: 'ADD_PHOTOS', photos: newFiles.map(createPhoto) });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const createBins = useCallback(
    async (toCreate: Group[], allGroups = state.groups) => {
      if (toCreate.length === 0 || !activeLocationId || state.isCreating) return;

      onSaving?.(true);
      dispatch({ type: 'START_CREATING' });

      const completed = new Map<string, string>();
      for (const group of allGroups) {
        if (group.status === 'created' && group.createdBinId) completed.set(group.id, group.createdBinId);
      }
      for (const group of toCreate) {
        dispatch({ type: 'SET_CREATING', id: group.id });
        try {
          const binId = group.createdBinId ?? (await addBin({
            name: group.name.trim(),
            locationId: activeLocationId,
            items: binItemsToPayload(group.items),
            notes: group.notes.trim(),
            tags: group.tags,
            areaId: group.areaId,
            icon: group.icon,
            color: group.color,
          })).id;
          const task = background.current.get(group.id);
          const files = await uploadBinPhotos(binId, group.failedPhotos ?? group.photos.map((p) => p.file), task);
          if (files.length) {
            dispatch({
              type: 'SET_UPLOAD_ERROR', id: group.id, binId, files,
              error: `${t.Bin} gespeichert, aber ${files.length} ${files.length === 1 ? 'Foto konnte' : 'Fotos konnten'} nicht hochgeladen werden.`,
            });
            continue;
          }
          if (task) {
            try {
              await queueAnalysis(binId, group.name.trim(), task);
            } catch {
              dispatch({ type: 'SET_UPLOAD_ERROR', id: group.id, binId, files: [],
                error: `${t.Bin} und Fotos gespeichert. Wiederhole den Vorgang, um die KI-Analyse zu bestätigen.` });
              continue;
            }
          }
          dispatch({ type: 'SET_CREATED', id: group.id, binId });
          completed.set(group.id, binId);
        } catch (err) {
          dispatch({
            type: 'SET_CREATE_ERROR',
            id: group.id,
            error: err instanceof Error ? err.message : `${t.Bin} konnte nicht erstellt werden`,
          });
        }
      }

      dispatch({ type: 'DONE_CREATING' });
      onSaving?.(false);
      notifyBinsChanged();

      const saved: CreatedBinInfo[] = [];
      for (const group of allGroups) {
        if (!group.name.trim()) continue;
        const id = completed.get(group.id);
        if (!id) return;
        saved.push({
          id,
          name: group.name.trim(),
          icon: group.icon,
          color: group.color,
          itemCount: group.items.length,
          analyzing: background.current.has(group.id),
        });
      }
      setSuccessBins(saved);
    },
    [activeLocationId, t, state.groups, state.isCreating, onSaving],
  );

  function saveInBackground() {
    const time = new Date().toLocaleString('de-DE', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const groups = state.groups.map((group, index) => {
      const notes = group.description?.trim() ?? '';
      const name = `${t.Bin} ${index + 1} · ${time}`;
      background.current.set(group.id, backgroundRequest(true, notes));
      dispatch({ type: 'UPDATE_GROUP', id: group.id, changes: { name, notes } });
      return { ...group, name, notes };
    });
    dispatch({ type: 'GO_TO_SUMMARY' });
    void createBins(groups, groups);
  }

  const handleCreateAll = useCallback(() => {
    const toCreate = state.groups.filter(
      (g) => g.name.trim() && (g.status === 'reviewed' || g.status === 'pending'),
    );
    createBins(toCreate);
  }, [state.groups, createBins]);

  const handleRetryFailed = useCallback(() => {
    const failed = state.groups.filter((g) => g.status === 'failed');
    createBins(failed);
  }, [state.groups, createBins]);

  if (successBins) {
    return (
      <div className={cn('flex min-h-full flex-col', standalonePage && 'px-1')}>
        <BinCreateSuccess
          createdBins={successBins}
          onCreateAnother={() => {
            setSuccessBins(null);
            onExitToForm();
          }}
          onClose={onComplete}
        />
      </div>
    );
  }

  const flowProgress = <FlowProgress state={state} />;

  return (
    <div className={cn('flex min-h-full flex-col gap-5', standalonePage && 'px-1')}>
      {headerToolbarTarget ? createPortal(flowProgress, headerToolbarTarget) : flowProgress}

      {state.step === 'group' && (
        <PhotoGroupingGrid
          aiReady={aiReady}
          canRecord={canRecord}
          state={state}
          dispatch={dispatch}
          effectiveMax={effectiveMax}
          locationId={activeLocationId}
          fileInputRef={fileInputRef}
          onAddMore={handleAddMore}
          onContinue={() => dispatch({ type: 'GO_TO_REVIEW' })}
          onBackground={aiReady && !isDemo && state.groups.every(g => !g.items.length && !g.name && !g.notes)
            ? saveInBackground : undefined}
          onBack={onExitToForm}
        />
      )}

      {state.step === 'review' && (
        <GroupReviewStep
          groups={state.groups}
          currentIndex={state.currentIndex}
          editingFromSummary={state.editingFromSummary}
          aiSettings={aiSettings}
          dispatch={dispatch}
          onCreateNow={handleCreateAll}
          isCreating={state.isCreating}
        />
      )}

      {state.step === 'summary' && (
        <GroupSummaryStep
          groups={state.groups}
          isCreating={state.isCreating}
          createdCount={state.createdCount}
          dispatch={dispatch}
          onCreateAll={handleCreateAll}
          onRetryFailed={handleRetryFailed}
        />
      )}
    </div>
  );
}
