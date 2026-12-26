import { useState } from 'react';
import { AreaPicker } from '@/features/areas/AreaPicker';
import { useAuth } from '@/lib/auth';
import { BulkUpdateDialog } from '@/lib/bulk/BulkUpdateDialog';
import { useTerminology } from '@/lib/terminology';
import { pluralizeBins } from './pluralizeBins';
import { updateBin } from './useBins';

interface BulkAreaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  binIds: string[];
  onDone: () => void;
}

export function BulkAreaDialog({ open, onOpenChange, binIds, onDone }: BulkAreaDialogProps) {
  const { activeLocationId } = useAuth();
  const t = useTerminology();
  const [areaId, setAreaId] = useState<string | null>(null);

  async function apply(ids: string[]) {
    await Promise.all(ids.map((id) => updateBin(id, { areaId })));
    setAreaId(null);
  }

  return (
    <BulkUpdateDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${t.Area} zuweisen`}
      description={`Ordne ${pluralizeBins(binIds.length, t)} einem ${t.area} zu.`}
      selectedIds={binIds}
      onApply={apply}
      onApplied={onDone}
      loadingLabel="Verschieben…"
    >
      <div className="space-y-2">
        <AreaPicker
          locationId={activeLocationId ?? undefined}
          value={areaId}
          onChange={setAreaId}
        />
      </div>
    </BulkUpdateDialog>
  );
}
