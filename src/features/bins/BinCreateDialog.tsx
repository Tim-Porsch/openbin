import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';
import { BinCreateForm } from './BinCreateForm';
import type { CreatedBinInfo } from './BinCreateSuccess';
import { BinCreateSuccess } from './BinCreateSuccess';
import { useAllTags as useAllTagsFetch } from './useBins';
import { useCreateBin } from './useCreateBin';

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
  const [successInfo, setSuccessInfo] = useState<CreatedBinInfo[] | null>(null);
  const [wizardSaving, setWizardSaving] = useState(false);
  const { submit, loading, recovery } = useCreateBin(activeLocationId, (bin) => setSuccessInfo([bin]));

  // Reset success state when dialog opens (not on close, to avoid flash during exit animation)
  useEffect(() => {
    if (open) setSuccessInfo(null);
  }, [open]);

  function handleOpenChange(open: boolean) {
    if (!loading && !wizardSaving && !recovery) onOpenChange(open);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent flush className="sm:max-w-lg h-[min(720px,85vh)]">
          {!successInfo && (
            <DialogHeader className="shrink-0 px-5 pt-4 pb-3 mb-0 text-left border-b border-[var(--border-subtle)]">
              <DialogTitle>Neue {t.Bin}</DialogTitle>
              <DialogDescription className="text-[13px]">Füge deinem Inventar eine neue {t.bin} hinzu.</DialogDescription>
            </DialogHeader>
          )}
          {activeLocationId && (
            <div className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] px-5 pt-5 flex flex-col">
              {recovery ?? (successInfo ? (
                <BinCreateSuccess
                  createdBins={successInfo}
                  onCreateAnother={() => setSuccessInfo(null)}
                  onClose={() => handleOpenChange(false)}
                />
              ) : (
                <BinCreateForm
                  mode="full"
                  locationId={activeLocationId}
                  onSubmit={submit}
                  submitting={loading}
                  showCancel
                  onCancel={() => handleOpenChange(false)}
                  prefillName={prefillName}
                  allTags={allTags}
                  initialPhotos={initialPhotos}
                  initialGroups={initialGroups}
                  onInitialPhotosConsumed={onInitialPhotosConsumed}
                  onWizardComplete={() => handleOpenChange(false)}
                  onWizardSaving={setWizardSaving}
                />
              ))}
            </div>
          )}
        </DialogContent>
    </Dialog>
  );
}
