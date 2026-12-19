import { compressBlobImage } from './compressImage';

export function compressImageForAi(file: Blob): Promise<Blob> {
  return compressBlobImage(file, {
    maxDimension: 2048,
    quality: 0.9,
    outputType: 'image/webp',
  });
}
