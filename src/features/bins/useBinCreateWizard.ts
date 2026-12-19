import { useState } from 'react';

interface UseBinCreateWizardOptions {
  initialPhotos?: File[] | null;
  initialGroups?: number[] | null;
}

export function useBinCreateWizard({ initialPhotos, initialGroups }: UseBinCreateWizardOptions) {
  const [pickedFiles, setPickedFiles] = useState<File[] | null>(null);

  // Only an explicit gallery multi-select or "Next bin" starts bulk creation.
  // The number of photos on the single-bin form says nothing about bin count.
  const effectiveGroups = pickedFiles?.map((_, i) => i) ?? initialGroups ?? null;
  return {
    wizardActive: new Set(effectiveGroups).size > 1,
    effectivePhotos: pickedFiles ?? initialPhotos ?? null,
    effectiveGroups,
    promoteFiles: (files: File[]) => setPickedFiles(files),
    exitWizard: () => setPickedFiles(null),
  };
}
