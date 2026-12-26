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

interface BulkCheckoutItemsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  onConfirm: () => Promise<void>;
}

export function BulkCheckoutItemsDialog({ open, onOpenChange, count, onConfirm }: BulkCheckoutItemsDialogProps) {
  const [loading, setLoading] = useState(false);
  async function handleConfirm() {
    setLoading(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{count} {count === 1 ? 'Gegenstand' : 'Gegenstände'} ausleihen?</DialogTitle>
          <DialogDescription>Bereits ausgeliehene Gegenstände werden übersprungen.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>Abbrechen</Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? 'Wird ausgeliehen…' : 'Ausleihen'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
