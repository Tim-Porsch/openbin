import { useMemo, useState } from 'react';
import { BinPickerList } from '@/components/ui/bin-picker-list';
import { useBinList } from '@/features/bins/useBins';
import { BulkUpdateDialog } from '@/lib/bulk/BulkUpdateDialog';
import { useTerminology } from '@/lib/terminology';
import type { ItemCheckoutWithContext } from '@/types';

interface BulkReturnToBinDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checkouts: ItemCheckoutWithContext[];
  onApply: (checkoutIds: string[], targetBinId: string, targetBinName: string) => Promise<void>;
}

export function BulkReturnToBinDialog({
  open,
  onOpenChange,
  checkouts,
  onApply,
}: BulkReturnToBinDialogProps) {
  const t = useTerminology();
  const [search, setSearch] = useState('');
  const [targetId, setTargetId] = useState<string | null>(null);
  const { bins } = useBinList(undefined, 'name', undefined, !open);
  const targetName = bins.find((b) => b.id === targetId)?.name ?? '';
  const originBinCount = useMemo(
    () => new Set(checkouts.map((c) => c.origin_bin_id)).size,
    [checkouts],
  );

  const ids = checkouts.map((c) => c.id);

  return (
    <BulkUpdateDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setTargetId(null);
          setSearch('');
        }
        onOpenChange(v);
      }}
      title={`${ids.length} ${ids.length === 1 ? 'Gegenstand' : 'Gegenstände'} in die gewählte ${t.bin} zurückgeben`}
      description={`Die Gegenstände stammen aus ${originBinCount} ${originBinCount === 1 ? t.bin : t.bins}. Alle werden an das gewählte Ziel verschoben.`}
      selectedIds={ids}
      onApply={async (checkoutIds) => {
        if (!targetId) return;
        await onApply(checkoutIds, targetId, targetName);
      }}
      applyDisabled={!targetId}
      applyLabel="Zurückgeben"
      loadingLabel="Wird zurückgegeben…"
    >
      <BinPickerList
        selectedBinId={targetId}
        onSelect={setTargetId}
        search={search}
        onSearchChange={setSearch}
        paused={!open}
      />
    </BulkUpdateDialog>
  );
}
