import { expect, it } from 'vitest';
import { inventoryDiff } from '../inventoryDiff';

const items = ['Plaster', 'Tape', 'Screws', 'Brush'].map((name, i) => ({ id: String(i), name, quantity: 3 }));
it('preselects only distinct new items and confirmed counts, protecting checkouts and removals', () => {
  const review = inventoryDiff(
    items,
    {
      observations: [
        { index: 0, name: 'Plaster', quantity: null, status: 'empty' },
        { index: 1, name: 'Tape', quantity: null, status: 'missing' },
        { index: 2, name: 'Screws', quantity: 7, status: 'visible' },
        { index: 3, name: 'Brush', quantity: 2, status: 'visible' },
        { index: -1, name: 'Hammer', quantity: null, status: 'new' },
        { index: -1, name: 'hammer ', quantity: null, status: 'new' },
        { index: -1, name: 'BRUSH', quantity: null, status: 'new' },
      ],
    },
    new Set(['3']),
  );
  expect(review.choices.filter((c) => c.selected).map((c) => c.name)).toEqual(['Hammer', 'Screws']);
  expect(review.choices.filter((c) => !c.selected).map((c) => c.name)).toEqual(['Plaster', 'Tape']);
  expect(review.checked).toEqual(['Brush']);
  expect(review.evidence.confirmed).toEqual(['2']);
  expect(review.evidence.missing).toEqual(['1']);
});
it('keeps omitted, ambiguous, duplicate and mismatched observations', () => {
  const review = inventoryDiff(
    items,
    {
      observations: [
        { index: 0, name: 'Plaster', quantity: 2, status: 'uncertain' },
        { index: 1, name: 'Tape', quantity: 2, status: 'visible' },
        { index: 1, name: 'Tape', quantity: 1, status: 'visible' },
        { index: 2, name: 'Tape', quantity: 1, status: 'visible' },
      ],
    },
    new Set(),
  );
  expect(review.choices.every((c) => !c.selected)).toBe(true);
  expect(review.choices).toHaveLength(4);
  expect(review.evidence.missing).toEqual([]);
});

it('separates probable and possible sightings without quantity or removal changes', () => {
  const diff = inventoryDiff(
    items.slice(0, 2),
    {
      coverage: 'partial',
      observations: [
        { index: 0, name: 'Plaster', status: 'probable', quantity: 1, evidence: 'blue label' },
        { index: 1, name: 'Tape', status: 'possible', quantity: null, evidence: 'roll edge' },
      ],
    },
    new Set(),
  );
  expect(diff.evidence).toMatchObject({ confirmed: [], probable: ['0'], possible: ['1'], missing: [] });
  expect(diff.choices.map((c) => c.selected)).toEqual([false, false]);
  expect(diff.choices[0].evidence).toBe('blue label');
});
