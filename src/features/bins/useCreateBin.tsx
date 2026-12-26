import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { useTerminology } from '@/lib/terminology';
import { useWarnOnUnload } from '@/lib/useWarnOnUnload';
import { pluralize } from '@/lib/utils';
import type { BinCreateFormData } from './BinCreateForm';
import type { CreatedBinInfo } from './BinCreateSuccess';
import { type BackgroundRequest, createBinWithPhotos, queueAnalysis, uploadBinPhotos } from './createBinWithPhotos';
import { notifyBinsChanged } from './useBins';

interface PendingUpload {
  bin: CreatedBinInfo;
  files: File[];
  background?: BackgroundRequest;
  error?: string;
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

  async function finish(token: number, bin: CreatedBinInfo, files: File[], background?: BackgroundRequest) {
    if (files.length) {
      setPending({ bin, files, background });
      return;
    }
    if (background) {
      try {
        await queueAnalysis(bin.id, bin.name, background);
        notifyBinsChanged();
      } catch (error) {
        setPending({ bin, files, background, error: error instanceof Error ? error.message : 'Please try again.' });
        return;
      }
    }
    if (token !== request.current) return;
    setPending(null);
    onComplete({ ...bin, analyzing: !!background });
  }

  async function submit(data: BinCreateFormData) {
    if (!locationId || saving.current || pending) return;
    saving.current = true;
    setLoading(true);
    const token = ++request.current;
    try {
      const { id, failed } = await createBinWithPhotos(locationId, data);
      await finish(token, { id, name: data.name, icon: data.icon, color: data.color, itemCount: data.items.length }, failed, data.background);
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
      const failed = await uploadBinPhotos(pending.bin.id, pending.files, pending.background);
      await finish(token, pending.bin, failed, pending.background);
    } finally {
      saving.current = false;
      setLoading(false);
    }
  }

  const recovery = pending && (
    <div className="space-y-4 py-4">
      <p role="alert" className="break-words">
        Saved “{pending.bin.name}”, but {pending.files.length
          ? `${pluralize(pending.files.length, 'photo')} failed to upload. Retry before leaving.`
          : `could not confirm AI analysis. ${pending.error}`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={loading} onClick={retry}>{loading ? 'Retrying…' : pending.files.length ? 'Retry upload' : 'Retry analysis'}</Button>
        <Button disabled={loading} variant="outline" onClick={() => finish(request.current, pending.bin, [])}>
          {pending.background ? 'Skip retry' : `Skip failed ${pending.files.length === 1 ? 'photo' : 'photos'}`}
        </Button>
      </div>
    </div>
  );
  return { submit, loading, recovery };
}
