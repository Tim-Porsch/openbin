import { expect, it } from 'vitest';
import { computeLabelsPerPage, computePageSize } from '../labelFormats';
import { defaultGrid, layouts, makePaper, type PaperGrid, pageRange, papers, sheetPages } from '../paper';
import { mergeLoadedSettings } from '../usePrintSettings';

it('fits every preset and arbitrary grids on each sheet in either orientation', () => {
  for (const size of Object.keys(papers) as PaperGrid['size'][]) {
    for (const orientation of ['portrait', 'landscape'] as const) {
      for (const [columns, rows] of [...layouts, [7, 9], [10, 10]]) {
        const format = makePaper({ ...defaultGrid, size, columns, rows }, orientation);
        const { width, height } = computePageSize(format);
        const [w, h] = orientation === 'portrait' ? papers[size] : [...papers[size]].reverse();
        expect(width * 25.4).toBeCloseTo(w);
        expect(height * 25.4).toBeCloseTo(h);
        expect(computeLabelsPerPage(format)).toBe(columns * rows);
        expect(parseFloat(format.cellWidth) * columns * 25.4 + 20).toBeCloseTo(w);
        expect(parseFloat(format.cellHeight) * rows * 25.4 + 20).toBeCloseTo(h);
      }
    }
  }
});
it('keeps preview and output aligned when starting partway through a sheet', () => {
  const bins = Array.from({ length: 26 }, (_, i) => i);
  const pages = sheetPages(bins, 12, 3);
  expect(pages.map((page) => page.length)).toEqual([12, 12, 5]);
  expect(pages[0].slice(0, 4)).toEqual([null, null, null, 0]);
  pages.forEach((page, i) => {
    expect(bins.slice(...pageRange(i, 12, 3))).toEqual(page.filter((item) => item !== null));
  });
  expect(sheetPages([], 12, 7)).toEqual([]);
});
it('remembers legacy stickers while respecting a later selection and custom settings', () => {
  const legacy = mergeLoadedSettings({ formatKey: 'avery-5126' });
  expect(legacy.formatKey).toBe('paper');
  expect(legacy.stickerKey).toBe('avery-5126');
  expect(mergeLoadedSettings({ ...legacy, formatKey: 'avery-5126' }).formatKey).toBe('avery-5126');
  expect(
    mergeLoadedSettings({
      formatKey: 'avery-5126',
      customState: { customizing: true, overrides: { columns: 4 } },
    }).formatKey,
  ).toBe('avery-5126');
});
