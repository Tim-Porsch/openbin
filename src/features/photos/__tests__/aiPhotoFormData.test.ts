import { describe, expect, it } from 'vitest';
import { buildAiPhotoFormData } from '../aiPhotoFormData';

function photo(name = 'a.jpg') {
  return new File(['img'], name, { type: 'image/jpeg' });
}

describe('buildAiPhotoFormData', () => {
  it('uses photo for a single photo and photos for multiple', () => {
    const single = buildAiPhotoFormData({ photos: [photo()] });
    expect(single.get('photo')).toBeInstanceOf(File);
    expect(single.getAll('photos')).toHaveLength(0);

    const multiple = buildAiPhotoFormData({ photos: [photo('a.jpg'), photo('b.jpg')] });
    expect(multiple.get('photo')).toBeNull();
    expect(multiple.getAll('photos')).toHaveLength(2);
  });

  it('includes locationId and previousResult when provided', () => {
    const previousResult = { name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] };
    const data = buildAiPhotoFormData({
      photos: [photo()],
      locationId: 'loc-1',
      previousResult,
    });

    expect(data.get('locationId')).toBe('loc-1');
    expect(data.get('previousResult')).toBe(JSON.stringify(previousResult));
  });

  it('omits context fields when not provided, blank, or empty', () => {
    const data = buildAiPhotoFormData({
      photos: [photo()],
      userText: '   ',
      currentItems: [],
    });

    expect(data.get('userText')).toBeNull();
    expect(data.get('currentItems')).toBeNull();
  });

  it('appends trimmed userText and currentItems JSON', () => {
    const currentItems = [
      { name: 'Hammer', quantity: 2 },
      { name: 'Nails', quantity: null },
    ];
    const data = buildAiPhotoFormData({
      photos: [photo()],
      userText: '  Two hammers and some nails  ',
      currentItems,
    });

    expect(data.get('userText')).toBe('Two hammers and some nails');
    expect(data.get('currentItems')).toBe(JSON.stringify(currentItems));
  });
});
