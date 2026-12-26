import type { LabelFormat } from './labelFormats';
import { mmToInches } from './pdfUnits';

export const papers = {
  A4: [210, 297],
  A5: [148, 210],
  A3: [297, 420],
  'US Letter': [215.9, 279.4],
} as const;
export type PaperGrid = { size: keyof typeof papers; columns: number; rows: number; margin: number };
export const defaultGrid: PaperGrid = { size: 'A4', columns: 3, rows: 4, margin: 10 };
export const layouts = [
  [1, 1],
  [1, 2],
  [2, 2],
  [2, 3],
  [2, 4],
  [3, 4],
  [3, 5],
  [4, 6],
  [5, 7],
] as const;

export function makePaper(grid: PaperGrid, orientation: 'portrait' | 'landscape' = 'portrait'): LabelFormat {
  const [short, long] = papers[grid.size];
  const [width, height] = orientation === 'portrait' ? [short, long] : [long, short];
  const w = (width - 2 * grid.margin) / grid.columns;
  const h = (height - 2 * grid.margin) / grid.rows;
  const side = Math.min(w, h);
  const margin = `${mmToInches(grid.margin)}in`;
  const font = Math.min(24, Math.max(4, side * 0.17));
  return {
    key: 'paper',
    name: `${grid.size} · ${grid.columns * grid.rows} pro Blatt`,
    pageWidth: mmToInches(width),
    pageHeight: mmToInches(height),
    orientation,
    columns: grid.columns,
    cellWidth: `${mmToInches(w)}in`,
    cellHeight: `${mmToInches(h)}in`,
    pageMarginLeft: margin,
    pageMarginRight: margin,
    pageMarginTop: margin,
    pageMarginBottom: margin,
    qrSize: `${mmToInches(side * 0.62)}in`,
    padding: `${Math.min(14, side * 0.13)}pt`,
    nameFontSize: `${font}pt`,
    codeFontSize: `${font * 1.25}pt`,
  };
}

export function sheetPages<T>(items: T[], capacity: number, skip = 0) {
  const slots: (T | null)[] = [...Array(skip).fill(null), ...items];
  const pages: (T | null)[][] = [];
  if (!items.length) return pages;
  for (let i = 0; i < slots.length; i += capacity) pages.push(slots.slice(i, i + capacity));
  return pages;
}
export function pageRange(page: number, capacity: number, skip: number) {
  return [Math.max(0, page * capacity - skip), (page + 1) * capacity - skip] as const;
}
