import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTerminology } from '@/lib/terminology';
import type { TagEntry } from './useTags';

interface BulkDeleteTagsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tags: string[];
  binsAffected: number;
  onConfirm: () => Promise<void>;
}

export function BulkDeleteTagsDialog({ open, onOpenChange, tags, binsAffected, onConfirm }: BulkDeleteTagsDialogProps) {
  const t = useTerminology();
  const [loading, setLoading] = useState(false);
  async function handle() {
    setLoading(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }
  const preview =
    tags.slice(0, 5).map((tag) => `"${tag}"`).join(', ') + (tags.length > 5 ? `, +${tags.length - 5} weitere` : '');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {tags.length} {tags.length === 1 ? 'Tag' : 'Tags'} löschen?
          </DialogTitle>
          <DialogDescription>
            Entfernt {preview} aus diesem {t.location}. Etwa {binsAffected} {binsAffected === 1 ? t.bin : t.bins} werden aktualisiert. Untergeordnete Tags werden auf die oberste Ebene verschoben.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            Abbrechen
          </Button>
          <Button variant="destructive" onClick={handle} disabled={loading}>
            {loading ? 'Wird gelöscht…' : 'Löschen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Caller passes the tag list — sums their bin counts to a single number for the dialog copy. */
export function sumBinCounts(allTags: TagEntry[], selectedTagNames: string[]): number {
  const sel = new Set(selectedTagNames);
  return allTags.reduce((sum, t) => (sel.has(t.tag) ? sum + t.count : sum), 0);
}
