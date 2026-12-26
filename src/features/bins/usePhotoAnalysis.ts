import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_AI_PHOTOS } from '@/features/ai/aiConstants';
import type { AnalyzeStreamMode } from '@/features/ai/analyzeLabel';
import { useAiStream } from '@/features/ai/useAiStream';
import { type BinItemPayload, buildAiPhotoFormData, compressPhotosForAi } from '@/features/photos/aiPhotoFormData';
import type { AiSuggestions } from '@/types';

export interface PhotoAnalysisContext {
  userText?: string;
  currentItems?: BinItemPayload[];
}

interface UsePhotoAnalysisOptions {
  locationId: string;
  aiConfigured: boolean;
  onApplyDirect?: (result: AiSuggestions) => void;
  onAiSetupNeeded?: () => void;
}

interface PhotoEntry {
  file: File;
  previewUrl: string;
}

type AnalysisMode = 'analyze' | 'reanalyze';

export function usePhotoAnalysis({
  locationId,
  aiConfigured,
  onApplyDirect,
  onAiSetupNeeded,
}: UsePhotoAnalysisOptions) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<PhotoEntry[]>([]);
  const entriesRef = useRef<PhotoEntry[]>([]);
  const photos = useMemo(() => entries.map((entry) => entry.file), [entries]);
  const photoPreviews = useMemo(() => entries.map((entry) => entry.previewUrl), [entries]);

  const requestIdRef = useRef(0);
  const pendingRef = useRef(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionError, setCompressionError] = useState<string | null>(null);

  const analyze = useAiStream<AiSuggestions>('/api/ai/analyze-image/stream', 'Fotos konnten nicht analysiert werden');
  const reanalyze = useAiStream<AiSuggestions>('/api/ai/reanalyze-image/stream', 'Fotos konnten nicht neu analysiert werden');
  const analyzing = analyze.isStreaming || reanalyze.isStreaming || isCompressing;
  const analyzeError = compressionError ?? analyze.error ?? reanalyze.error;
  const analyzeMode: AnalyzeStreamMode = reanalyze.isStreaming
    ? 'reanalyze'
    : analyze.isStreaming
      ? 'analyze'
      : 'idle';
  const analyzePartialText = reanalyze.isStreaming
    ? reanalyze.partialText
    : analyze.partialText;

  const commitEntries = useCallback((next: PhotoEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
  }, []);

  const invalidateAnalysis = useCallback(() => {
    requestIdRef.current += 1;
    pendingRef.current = false;
    setIsCompressing(false);
    setCompressionError(null);
    analyze.cancel();
    reanalyze.cancel();
    analyze.clear();
    reanalyze.clear();
  }, [analyze.cancel, analyze.clear, reanalyze.cancel, reanalyze.clear]);

  useEffect(() => {
    // StrictMode can replay mount effects after the capture flow has already seeded files.
    if (entriesRef.current.length) {
      commitEntries(entriesRef.current.map(({ file }) => ({ file, previewUrl: URL.createObjectURL(file) })));
    }
    return () => {
      requestIdRef.current += 1;
      for (const entry of entriesRef.current) URL.revokeObjectURL(entry.previewUrl);
    };
  }, [commitEntries]);

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    addPhotosFromFiles(Array.from(files));
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleRemovePhoto(index: number) {
    const current = entriesRef.current;
    const removed = current[index];
    if (!removed) return;
    URL.revokeObjectURL(removed.previewUrl);
    commitEntries(current.filter((_, i) => i !== index));
    invalidateAnalysis();
  }

  const addPhotosFromFiles = useCallback(
    (files: File[]) => {
      const current = entriesRef.current;
      const remaining = MAX_AI_PHOTOS - current.length;
      if (remaining <= 0 || files.length === 0) return;
      const newEntries = files
        .slice(0, remaining)
        .map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
      if (newEntries.length === 0) return;
      commitEntries([...current, ...newEntries]);
      invalidateAnalysis();
    },
    [commitEntries, invalidateAnalysis],
  );

  const clearPhotos = useCallback(() => {
    for (const entry of entriesRef.current) URL.revokeObjectURL(entry.previewUrl);
    commitEntries([]);
    invalidateAnalysis();
  }, [commitEntries, invalidateAnalysis]);

  async function runAnalysis(
    mode: AnalysisMode,
    previousResult: AiSuggestions | undefined,
    context?: PhotoAnalysisContext,
  ) {
    const files = entriesRef.current.map((entry) => entry.file);
    if (files.length === 0) return;
    if (!aiConfigured) {
      onAiSetupNeeded?.();
      return;
    }
    if (pendingRef.current) return;

    pendingRef.current = true;
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setIsCompressing(true);
    setCompressionError(null);
    if (mode === 'analyze') {
      reanalyze.clear();
    } else {
      analyze.clear();
    }

    let compressed: File[];
    try {
      compressed = await compressPhotosForAi(files);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      pendingRef.current = false;
      setIsCompressing(false);
      setCompressionError(
        err instanceof Error && err.message ? err.message : 'Fotos konnten nicht vorbereitet werden',
      );
      return;
    }

    if (requestId !== requestIdRef.current) return;

    setIsCompressing(false);
    const formData = buildAiPhotoFormData({
      photos: compressed,
      locationId,
      ...(previousResult ? { previousResult } : {}),
      ...context,
    });

    let result: AiSuggestions | null = null;
    try {
      result =
        mode === 'analyze'
          ? await analyze.stream(formData)
          : await reanalyze.stream(formData);
    } catch {
      // Stream errors are surfaced by useAiStream.
    }

    if (requestId !== requestIdRef.current) return;
    pendingRef.current = false;
    if (result) onApplyDirect?.(result);
  }

  async function handleAnalyze(context?: PhotoAnalysisContext) {
    await runAnalysis('analyze', undefined, context);
  }

  async function handleReanalyze(previousResult: AiSuggestions, context?: PhotoAnalysisContext) {
    await runAnalysis('reanalyze', previousResult, context);
  }

  return {
    fileInputRef,
    photos,
    photoPreviews,
    analyzing,
    analyzeError,
    analyzeMode,
    analyzePartialText,
    cancelAnalyze: invalidateAnalysis,
    handlePhotoSelect,
    handleRemovePhoto,
    handleAnalyze,
    handleReanalyze,
    addPhotosFromFiles,
    clearPhotos,
  };
}
