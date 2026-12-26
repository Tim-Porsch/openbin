import { useMemo, useState } from 'react';
import { Label } from '@/components/ui/label';
import { BulkUpdateDialog } from '@/lib/bulk/BulkUpdateDialog';
import { cn, inputBase } from '@/lib/utils';
import { getParentEligibleTags } from './tagHelpers';
import type { TagEntry } from './useTags';

interface BulkSetParentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedTagNames: string[];
  allTags: TagEntry[];
  tagParents: Map<string, string>;
  onApply: (tags: string[], parentTag: string | null) => Promise<void>;
}

export function BulkSetParentDialog({
  open,
  onOpenChange,
  selectedTagNames,
  allTags,
  tagParents,
  onApply,
}: BulkSetParentDialogProps) {
  const [parentValue, setParentValue] = useState('');
  const eligible = useMemo(
    () => getParentEligibleTags(allTags, tagParents, selectedTagNames),
    [allTags, tagParents, selectedTagNames],
  );

  return (
    <BulkUpdateDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setParentValue('');
        onOpenChange(v);
      }}
      title={`Übergeordnetes Tag für ${selectedTagNames.length} ${selectedTagNames.length === 1 ? 'Tag' : 'Tags'} festlegen`}
      description="Wähle ein übergeordnetes Tag oder „Keines“, um die Zuordnung zu entfernen."
      selectedIds={selectedTagNames}
      onApply={(tags) => onApply(tags, parentValue || null)}
      applyLabel="Speichern"
      loadingLabel="Wird gespeichert…"
    >
      <div className="space-y-2">
        <Label htmlFor="bulk-set-parent-select">Übergeordnetes Tag</Label>
        <select
          id="bulk-set-parent-select"
          value={parentValue}
          onChange={(e) => setParentValue(e.target.value)}
          className={cn(inputBase, 'h-10 focus-visible:ring-2 focus-visible:ring-[var(--accent)]')}
        >
          <option value="">Keines</option>
          {eligible.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </div>
    </BulkUpdateDialog>
  );
}
