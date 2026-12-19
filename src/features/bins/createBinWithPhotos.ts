import { compressImage } from '@/features/photos/compressImage';
import { addPhoto } from '@/features/photos/usePhotos';
import type { BinCreateFormData } from './BinCreateForm';
import { addBin } from './useBins';

export async function createBinWithPhotos(locationId: string, data: BinCreateFormData) {
  const { photos, cardStyle, ...fields } = data;
  const { id } = await addBin({ ...fields, locationId, cardStyle: cardStyle || undefined });
  const uploads = await Promise.allSettled(photos.map(async (photo) => {
    const compressed = await compressImage(photo);
    const file = compressed instanceof File
      ? compressed
      : new File([compressed], photo.name, { type: compressed.type || 'image/jpeg' });
    await addPhoto(id, file);
  }));
  const failed = uploads.filter((result) => result.status === 'rejected').length;
  return { id, failed };
}
