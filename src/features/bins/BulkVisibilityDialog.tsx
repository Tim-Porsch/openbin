import { useState } from 'react';
import { BulkUpdateDialog } from '@/lib/bulk/BulkUpdateDialog';
import { useTerminology } from '@/lib/terminology';
import type { BinVisibility } from '@/types';
import { pluralizeBins } from './pluralizeBins';
import { updateBin } from './useBins';
import { VisibilityPicker } from './VisibilityPicker';

interface BulkVisibilityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  binIds: string[];
  onDone: () => void;
}

export function BulkVisibilityDialog({ open, onOpenChange, binIds, onDone }: BulkVisibilityDialogProps) {
  const t = useTerminology();
  const [visibility, setVisibility] = useState<BinVisibility>('location');

  async function apply(ids: string[]) {
    await Promise.all(ids.map((id) => updateBin(id, { visibility })));
    setVisibility('location');
  }

  return (
    <BulkUpdateDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Sichtbarkeit ändern"
      description={`Sichtbarkeit für ${pluralizeBins(binIds.length, t)} festlegen. Nicht eigene ${t.bins}, die auf privat gesetzt werden, überspringt der Server.`}
      selectedIds={binIds}
      onApply={apply}
      onApplied={onDone}
    >
      <div className="space-y-2">
        <VisibilityPicker value={visibility} onChange={setVisibility} />
      </div>
    </BulkUpdateDialog>
  );
}
