import { describe, expect, it } from 'vitest';
import { buildQuickCaptureFormData, formatQuickCaptureName, toCaptureFiles } from '../quickCapture';
import type { CapturedPhoto } from '../useCapture';

function photo(id: string, blob: Blob = new Blob(['img'], { type: 'image/jpeg' })): CapturedPhoto {
  return {
    id,
    blob,
    thumbnailUrl: `blob:${id}`,
    status: 'uploaded',
    groupId: 0,
  };
}

describe('quickCapture helpers', () => {
  it('formats the snapshot name with the localized bin label and timestamp', () => {
    const date = new Date('2026-12-26T14:05:00');
    expect(formatQuickCaptureName('Kiste', date)).toMatch(/^Kiste · /);
    expect(formatQuickCaptureName('Kiste', date)).toContain('14:05');
  });

  it('converts captured blobs to named JPEG files and reuses existing files', () => {
    const existing = new File(['x'], 'existing.png', { type: 'image/png' });
    const files = toCaptureFiles([photo('p1'), photo('p2', existing)]);
    expect(files).toHaveLength(2);
    expect(files[0]).toBeInstanceOf(File);
    expect(files[0].name).toBe('capture-1.jpg');
    expect(files[1]).toBe(existing);
  });

  it('builds a plain snapshot with description preserved as notes when AI is off', () => {
    const startedAt = new Date('2026-12-26T14:05:00');
    const data = buildQuickCaptureFormData({
      photos: [photo('p1')],
      description: '  Router unterm Regal  ',
      binLabel: 'Kiste',
      startedAt,
      aiConfigured: false,
    });

    expect(data.name).toBe(formatQuickCaptureName('Kiste', startedAt));
    expect(data.notes).toBe('Router unterm Regal');
    expect(data.items).toEqual([]);
    expect(data.tags).toEqual([]);
    expect(data.visibility).toBe('location');
    expect(data.photos).toHaveLength(1);
    expect(data.background).toBeUndefined();
  });

  it('queues background AI with the description both as notes and userText', () => {
    const startedAt = new Date('2026-12-26T14:05:00');
    const data = buildQuickCaptureFormData({
      photos: [photo('p1'), photo('p2')],
      description: '  Kabel und Adapter  ',
      binLabel: 'Kiste',
      startedAt,
      aiConfigured: true,
    });

    expect(data.name).toBe(formatQuickCaptureName('Kiste', startedAt));
    expect(data.notes).toBe('Kabel und Adapter');
    expect(data.background).toMatchObject({
      rename: true,
      userText: 'Kabel und Adapter',
      photoIds: [],
    });
    expect(data.background?.keys).toBeInstanceOf(Map);
    expect(data.photos).toHaveLength(2);
  });
});
