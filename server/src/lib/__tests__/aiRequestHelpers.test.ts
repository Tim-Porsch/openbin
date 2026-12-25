import { describe, expect, it } from 'vitest';
import { parseCurrentItems, parseOptionalUserText } from '../aiRequestHelpers.js';

describe('parseOptionalUserText', () => {
  it('returns undefined for missing or blank input', () => {
    expect(parseOptionalUserText(undefined)).toBeUndefined();
    expect(parseOptionalUserText(null)).toBeUndefined();
    expect(parseOptionalUserText('')).toBeUndefined();
    expect(parseOptionalUserText('   \n ')).toBeUndefined();
  });

  it('trims and returns user text', () => {
    expect(parseOptionalUserText('  three rolls of tape  ')).toBe('three rolls of tape');
  });

  it('rejects text over 5000 characters with a validation error message', () => {
    expect(parseOptionalUserText('a'.repeat(5000))).toHaveLength(5000);
    expect(() => parseOptionalUserText('a'.repeat(5001))).toThrow('userText must be 5000 characters or less');
  });

  it('rejects non-string input', () => {
    expect(() => parseOptionalUserText(['a'])).toThrow('userText must be a string');
  });
});

describe('parseCurrentItems', () => {
  it('returns undefined for missing, empty, or blank input', () => {
    expect(parseCurrentItems(undefined)).toBeUndefined();
    expect(parseCurrentItems(null)).toBeUndefined();
    expect(parseCurrentItems('')).toBeUndefined();
    expect(parseCurrentItems('   ')).toBeUndefined();
  });

  it('parses JSON arrays of strings and objects, normalizing quantities', () => {
    expect(
      parseCurrentItems('[{"name":" Tape ","quantity":2},"Scissors",{"name":"Box","quantity":0},{"name":""}]'),
    ).toEqual([
      { name: 'Tape', quantity: 2 },
      { name: 'Scissors' },
      { name: 'Box', quantity: null },
    ]);
  });

  it('accepts an already-parsed array', () => {
    expect(parseCurrentItems([{ name: 'Screwdriver', quantity: 3 }])).toEqual([
      { name: 'Screwdriver', quantity: 3 },
    ]);
  });

  it('returns undefined when every entry is invalid/empty', () => {
    expect(parseCurrentItems('["", {}, null, 5]')).toBeUndefined();
  });

  it('rejects invalid JSON', () => {
    expect(() => parseCurrentItems('{not json')).toThrow('currentItems must be valid JSON');
  });

  it('rejects valid JSON that is not an array', () => {
    expect(() => parseCurrentItems('{"name":"Bin"}')).toThrow('currentItems must be an array');
    expect(() => parseCurrentItems('"just a string"')).toThrow('currentItems must be an array');
    expect(() => parseCurrentItems(42)).toThrow('currentItems must be an array');
  });

  it('caps the list at 500 items', () => {
    const raw = JSON.stringify(Array.from({ length: 600 }, (_, i) => `Item ${i}`));
    expect(parseCurrentItems(raw)).toHaveLength(500);
  });

  it('clamps item names to 500 characters', () => {
    const longName = 'x'.repeat(600);
    expect(parseCurrentItems([{ name: longName }])).toEqual([{ name: 'x'.repeat(500), quantity: null }]);
    expect(parseCurrentItems(JSON.stringify([longName]))).toEqual([{ name: 'x'.repeat(500) }]);
  });

  it('nulls out invalid quantities and keeps finite positive integers up to 10000', () => {
    const items = [
      { name: 'Fractional', quantity: 2.5 },
      { name: 'Negative', quantity: -3 },
      { name: 'Zero', quantity: 0 },
      { name: 'Huge', quantity: 10001 },
      { name: 'NaN', quantity: Number.NaN },
      { name: 'Infinite', quantity: Number.POSITIVE_INFINITY },
      { name: 'String', quantity: '5' },
      { name: 'Min', quantity: 1 },
      { name: 'Max', quantity: 10000 },
    ];
    expect(parseCurrentItems(items)).toEqual([
      { name: 'Fractional', quantity: null },
      { name: 'Negative', quantity: null },
      { name: 'Zero', quantity: null },
      { name: 'Huge', quantity: null },
      { name: 'NaN', quantity: null },
      { name: 'Infinite', quantity: null },
      { name: 'String', quantity: null },
      { name: 'Min', quantity: 1 },
      { name: 'Max', quantity: 10000 },
    ]);
  });
});
