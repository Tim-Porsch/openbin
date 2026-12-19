import { compressImage } from '@/features/photos/compressImage';
import { addPhoto } from '@/features/photos/usePhotos';
import type { BinCreateFormData } from './BinCreateForm';
import { addBin } from './useBins';

export async function createBinWithPhotos(locationId: string, data: BinCreateFormData) {
  const { photos, cardStyle, ...fields } = data;
  const { id } = await addBin({ ...fields, locationId, cardStyle: cardStyle || undefined });
  async function upload(photo: File) {
    const compressed = await compressImage(photo);
    const file =
      compressed instanceof File
        ? compressed
        : new File([compressed], photo.name, { type: compressed.type || 'image/jpeg' });
    await addPhoto(id, file);
  }
  // Store the first successful upload first so the automatic cover follows capture order.
  let failed = 0;
  for (const photo of photos) {
    try {
      await upload(photo);
    } catch {
      failed++;
    }
  }
  return { id, failed };
}
