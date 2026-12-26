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

interface BulkReturnOriginalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  count: number;
  onConfirm: () => Promise<void>;
}

export function BulkReturnOriginalDialog({
  open,
  onOpenChange,
  count,
  onConfirm,
}: BulkReturnOriginalDialogProps) {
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {count} {count === 1 ? 'Gegenstand' : 'Gegenstände'} in die ursprüngliche {t.bin} zurückgeben?
          </DialogTitle>
          <DialogDescription>
            Jeder Gegenstand kehrt dorthin zurück, wo er ausgeliehen wurde.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            Abbrechen
          </Button>
          <Button onClick={handle} disabled={loading}>
            {loading ? 'Wird zurückgegeben…' : 'Zurückgeben'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
