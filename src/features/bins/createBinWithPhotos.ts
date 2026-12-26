import { compressImage } from '@/features/photos/compressImage';
import { addPhoto } from '@/features/photos/usePhotos';
import { apiFetch } from '@/lib/api';
import type { BinCreateFormData } from './BinCreateForm';
import { addBin } from './useBins';

export interface BackgroundRequest {
  rename: boolean;
  userText: string;
  photoIds: string[];
  keys: Map<File, string>;
}

export function backgroundRequest(rename: boolean, userText: string): BackgroundRequest {
  return { rename, userText, photoIds: [], keys: new Map() };
}

async function retryTransfer<T>(send: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await send();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      const transient = error instanceof TypeError || (error instanceof DOMException && error.name === 'AbortError') ||
        status === 408 || (status != null && status >= 500);
      if (attempt >= 2 || !transient) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 1000 : 3000));
    }
  }
}

export async function queueAnalysis(binId: string, name: string, request: BackgroundRequest) {
  const { photoIds, rename, userText } = request;
  await retryTransfer(() => apiFetch('/api/ai/background', {
    method: 'POST', body: { binId, name, photoIds, rename, userText }, timeout: 20_000,
  }));
}

export async function createBinWithPhotos(locationId: string, data: BinCreateFormData) {
  const { photos, cardStyle, background, ...fields } = data;
  const { id } = await addBin({ ...fields, locationId, cardStyle: cardStyle || undefined });
  return { id, failed: await uploadBinPhotos(id, photos, background) };
}

export async function uploadBinPhotos(id: string, photos: File[], background?: BackgroundRequest) {
  async function upload(photo: File) {
    const compressed = await compressImage(photo);
    const file =
      compressed instanceof File
        ? compressed
        : new File([compressed], photo.name, { type: compressed.type || 'image/jpeg' });
    if (!background) return addPhoto(id, file);
    const uploadId = background.keys.get(photo) ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    background.keys.set(photo, uploadId);
    const photoId = await retryTransfer(() => addPhoto(id, file, { uploadId }));
    background.photoIds.push(photoId);
    background.keys.delete(photo);
  }
  // Store the first successful upload first so the automatic cover follows capture order.
  const failed: File[] = [];
  for (const photo of photos) {
    try {
      await upload(photo);
    } catch {
      failed.push(photo);
    }
  }
  return failed;
}
