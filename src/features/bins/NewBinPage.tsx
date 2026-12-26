import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '@/components/ui/toast';
import { setCapturedReturnTarget } from '@/features/capture/capturedPhotos';
import { useReopenCreateOnCapture } from '@/features/capture/useAutoOpenOnCapture';
import { useActiveLocation } from '@/features/locations/useLocations';
import { useTerminology } from '@/lib/terminology';
import type { BinCreateFormData } from './BinCreateForm';
import { BinCreateForm } from './BinCreateForm';
import { createBinWithPhotos } from './createBinWithPhotos';

export function NewBinPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const activeLocation = useActiveLocation();
  const t = useTerminology();

  const [initialPhotos, setInitialPhotos] = useState<File[] | null>(null);
  const [initialGroups, setInitialGroups] = useState<number[] | null>(null);

  const handleReopen = useCallback((files: File[], groups: number[] | null) => {
    setInitialPhotos(files.length > 0 ? files : null);
    setInitialGroups(groups ?? null);
  }, []);
  useReopenCreateOnCapture(handleReopen);

  // Auto-open camera once on mount when ?camera=open is present.
  // Strip the param so a remount (after returning from /capture) doesn't re-fire.
  const cameraAutoOpenedRef = useRef(false);
  useEffect(() => {
    if (cameraAutoOpenedRef.current) return;
    if (searchParams.get('camera') !== 'open') return;
    cameraAutoOpenedRef.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete('camera');
    setSearchParams(next, { replace: true });
    setCapturedReturnTarget('bin-create');
    navigate('/capture', { state: { returnTo: location.pathname } });
  }, [searchParams, setSearchParams, navigate, location.pathname]);

  const galleryRequested = searchParams.get('gallery') === 'open';
  const galleryConsumedRef = useRef(false);
  useEffect(() => {
    if (galleryConsumedRef.current) return;
    if (!galleryRequested) return;
    galleryConsumedRef.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete('gallery');
    setSearchParams(next, { replace: true });
  }, [galleryRequested, searchParams, setSearchParams]);

  const handleSubmit = useCallback(async (data: BinCreateFormData) => {
    if (!activeLocation) return;
    setSubmitting(true);
    try {
      const { id, failed } = await createBinWithPhotos(activeLocation.id, data);
      if (failed > 0) {
        showToast({ message: `${failed} photo${failed > 1 ? 's' : ''} failed to upload`, variant: 'error' });
      }
      navigate(`/bin/${id}`);
    } catch {
      showToast({ message: 'Failed to create bin', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  }, [activeLocation, navigate, showToast]);

  const handleWizardComplete = useCallback(() => {
    navigate('/');
  }, [navigate]);

  const fromAsk = searchParams.get('from') === 'ask';
  const handleCancel = useCallback(() => {
    if (fromAsk) {
      navigate(-1);
    } else {
      navigate('/');
    }
  }, [fromAsk, navigate]);

  const handleConsumed = useCallback(() => {
    setInitialPhotos(null);
    setInitialGroups(null);
  }, []);

  if (!activeLocation) return null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-4">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="shrink-0 text-2xl font-bold tracking-tight">New {t.bin}</h1>
        <span className="truncate text-sm text-[var(--text-secondary)]">{activeLocation.name}</span>
      </header>
      <BinCreateForm
        standalonePage
        mode="full"
        locationId={activeLocation.id}
        onSubmit={handleSubmit}
        submitting={submitting}
        onWizardComplete={handleWizardComplete}
        showCancel
        onCancel={handleCancel}
        initialPhotos={initialPhotos}
        onInitialPhotosConsumed={handleConsumed}
        initialGroups={initialGroups}
        triggerFilePickerOnMount={galleryRequested}
      />
    </div>
  );
}
