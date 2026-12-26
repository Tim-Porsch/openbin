import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useTerminology } from '@/lib/terminology';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { pluralize } from '@/lib/utils';
import type { BinCreateFormData } from './BinCreateForm';
import type { CreatedBinInfo } from './BinCreateSuccess';
import { createBinWithPhotos, uploadBinPhotos } from './createBinWithPhotos';

interface PendingUpload {
  bin: CreatedBinInfo;
  files: File[];
}

export function useCreateBin(locationId: string | null, onComplete: (bin: CreatedBinInfo) => void) {
  const { showToast } = useToast();
  const t = useTerminology();
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const request = useRef(0);
  const saving = useRef(false);
  useWarnOnUnload(loading || !!pending);

  // Don't navigate away from another page when a slow upload completes.
  useEffect(() => () => { request.current++; }, []);

  function finish(bin: CreatedBinInfo, files: File[]) {
    setPending(files.length ? { bin, files } : null);
    if (!files.length) onComplete(bin);
  }

  async function submit(data: BinCreateFormData) {
    if (!locationId || saving.current || pending) return;
    saving.current = true;
    setLoading(true);
    const token = ++request.current;
    try {
      const { id, failed } = await createBinWithPhotos(locationId, data);
      if (token === request.current) {
        finish({ id, name: data.name, icon: data.icon, color: data.color, itemCount: data.items.length }, failed);
      }
    } catch {
      showToast({ message: `Failed to create ${t.bin}`, variant: 'error' });
    } finally {
      saving.current = false;
      setLoading(false);
    }
  }

  async function retry() {
    if (!pending || saving.current) return;
    saving.current = true;
    setLoading(true);
    const token = ++request.current;
    try {
      const failed = await uploadBinPhotos(pending.bin.id, pending.files);
      if (token === request.current) finish(pending.bin, failed);
    } finally {
      saving.current = false;
      setLoading(false);
    }
  }

  const recovery = pending && (
    <div className="space-y-4 py-4">
      <p role="alert" className="break-words">
        Saved “{pending.bin.name}”, but {pluralize(pending.files.length, 'photo')} failed to upload.
        Retry before leaving to keep {pending.files.length === 1 ? 'this photo' : 'these photos'}.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={loading} onClick={retry}>{loading ? 'Uploading…' : 'Retry upload'}</Button>
        <Button disabled={loading} variant="outline" onClick={() => finish(pending.bin, [])}>
          Skip failed {pending.files.length === 1 ? 'photo' : 'photos'}
        </Button>
      </div>
    </div>
  );
  return { submit, loading, recovery };
}
