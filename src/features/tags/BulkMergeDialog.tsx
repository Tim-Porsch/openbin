import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BulkUpdateDialog } from '@/lib/bulk/BulkUpdateDialog';
import { useTerminology } from '@/lib/terminology';
import { cn, inputBase } from '@/lib/utils';
import type { TagEntry } from './useTags';

interface BulkMergeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedTagNames: string[];
  allTags: TagEntry[];
  binsAffected: number;
  onApply: (fromTags: string[], toTag: string) => Promise<void>;
}

export function BulkMergeDialog({
  open,
  onOpenChange,
  selectedTagNames,
  allTags,
  binsAffected,
  onApply,
}: BulkMergeDialogProps) {
  const t = useTerminology();
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [existingTarget, setExistingTarget] = useState('');
  const [newTarget, setNewTarget] = useState('');

  const candidates = useMemo(
    () => allTags.map((t) => t.tag),
    [allTags],
  );

  const target = mode === 'existing' ? existingTarget : newTarget.trim().toLowerCase();
  const targetValid =
    target.length > 0 &&
    /^[a-z0-9][a-z0-9-]{0,99}$/.test(target) &&
    selectedTagNames.some((t) => t !== target);

  return (
    <BulkUpdateDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setMode('existing');
          setExistingTarget('');
          setNewTarget('');
        }
        onOpenChange(v);
      }}
      title={`${selectedTagNames.length} ${selectedTagNames.length === 1 ? 'Tag' : 'Tags'} zusammenführen`}
      description={`In ein einziges Tag über etwa ${binsAffected} ${binsAffected === 1 ? t.bin : t.bins} zusammenführen. Die Originale werden gelöscht.`}
      selectedIds={selectedTagNames}
      onApply={(tags) => onApply(tags, target)}
      applyDisabled={!targetValid}
      applyLabel="Zusammenführen"
      loadingLabel="Wird zusammengeführt…"
    >
      <div className="flex flex-col gap-3">
        <div className="flex gap-1">
          <button
            type="button"
            className={cn(
              'flex-1 px-3 py-2 rounded-[var(--radius-sm)] text-[13px]',
              mode === 'existing'
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--bg-hover)] text-[var(--text-primary)]',
            )}
            onClick={() => setMode('existing')}
          >
            Vorhandenes verwenden
          </button>
          <button
            type="button"
            className={cn(
              'flex-1 px-3 py-2 rounded-[var(--radius-sm)] text-[13px]',
              mode === 'new'
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--bg-hover)] text-[var(--text-primary)]',
            )}
            onClick={() => setMode('new')}
          >
            Neues erstellen
          </button>
        </div>
        {mode === 'existing' ? (
          <div className="space-y-1">
            <Label htmlFor="bulk-merge-existing">Zusammenführen in</Label>
            <select
              id="bulk-merge-existing"
              value={existingTarget}
              onChange={(e) => setExistingTarget(e.target.value)}
              className={cn(inputBase, 'h-10')}
            >
              <option value="">Tag auswählen…</option>
              {candidates.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-1">
            <Label htmlFor="bulk-merge-new">Name des neuen Tags</Label>
            <Input
              id="bulk-merge-new"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              placeholder="elektronik"
              maxLength={100}
            />
          </div>
        )}
      </div>
    </BulkUpdateDialog>
  );
}
