import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';
import type { BinCreateFormData } from './BinCreateForm';
import { BinCreateForm } from './BinCreateForm';
import type { CreatedBinInfo } from './BinCreateSuccess';
import { BinCreateSuccess } from './BinCreateSuccess';
import { createBinWithPhotos } from './createBinWithPhotos';
import { useAllTags as useAllTagsFetch } from './useBins';

interface BinCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefillName?: string;
  allTags?: string[];
  initialPhotos?: File[] | null;
  initialGroups?: number[] | null;
  onInitialPhotosConsumed?: () => void;
}

export function BinCreateDialog({ open, onOpenChange, prefillName, allTags: allTagsProp, initialPhotos, initialGroups, onInitialPhotosConsumed }: BinCreateDialogProps) {
  const { activeLocationId } = useAuth();
  const t = useTerminology();
  const allTagsFetched = useAllTagsFetch(allTagsProp !== undefined);
  const allTags = allTagsProp ?? allTagsFetched;
  const { showToast } = useToast();

  const [loading, setLoading] = useState(false);
  const [successInfo, setSuccessInfo] = useState<CreatedBinInfo[] | null>(null);

  // Reset success state when dialog opens (not on close, to avoid flash during exit animation)
  useEffect(() => {
    if (open) setSuccessInfo(null);
  }, [open]);

  function handleOpenChange(open: boolean) {
    onOpenChange(open);
  }

  async function handleSubmit(data: BinCreateFormData) {
    if (!activeLocationId) return;
    setLoading(true);
    try {
      const { id, failed } = await createBinWithPhotos(activeLocationId, data);
      if (failed > 0) {
        showToast({ message: `${failed} photo${failed > 1 ? 's' : ''} failed to upload`, variant: 'error' });
      }
      setSuccessInfo([{
        id,
        name: data.name,
        icon: data.icon,
        color: data.color,
        itemCount: data.items.length,
      }]);
    } catch {
      showToast({ message: `Failed to create ${t.bin}`, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent flush className="sm:max-w-lg h-[min(720px,85vh)]">
          {!successInfo && (
            <DialogHeader className="shrink-0 px-5 pt-4 pb-3 mb-0 text-left border-b border-[var(--border-subtle)]">
              <DialogTitle>New {t.Bin}</DialogTitle>
              <DialogDescription className="text-[13px]">Add a new storage {t.bin} to your inventory.</DialogDescription>
            </DialogHeader>
          )}
          {activeLocationId && (
            <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] px-5 pt-5 flex flex-col">
              {successInfo ? (
                <BinCreateSuccess
                  createdBins={successInfo}
                  onCreateAnother={() => setSuccessInfo(null)}
                  onClose={() => handleOpenChange(false)}
                />
              ) : (
                <BinCreateForm
                  mode="full"
                  locationId={activeLocationId}
                  onSubmit={handleSubmit}
                  submitting={loading}
                  showCancel
                  onCancel={() => handleOpenChange(false)}
                  prefillName={prefillName}
                  allTags={allTags}
                  initialPhotos={initialPhotos}
                  initialGroups={initialGroups}
                  onInitialPhotosConsumed={onInitialPhotosConsumed}
                  onWizardComplete={() => handleOpenChange(false)}
                />
              )}
            </div>
          )}
        </DialogContent>
    </Dialog>
  );
}
