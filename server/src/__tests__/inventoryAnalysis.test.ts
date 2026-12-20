import { expect, it, vi } from 'vitest';
import { streamAiToWriter } from '../lib/aiStream.js';
import { compareInventory, reconcile, visionPrompt, visionSchema } from '../lib/inventoryAnalysis.js';

vi.mock('../lib/aiStream.js', () => ({ streamAiToWriter: vi.fn(), initSseResponse: vi.fn() }));

it('keeps the first pass blind and rechecks photos with bin context even after an empty detection', async () => {
  const call = vi.mocked(streamAiToWriter);
  call.mockResolvedValueOnce(JSON.stringify({ coverage: 'partial', objects: [] })).mockResolvedValueOnce(
    JSON.stringify({
      checks: [{ index: 0, status: 'visible', evidence: 'square plate beside bucket', quantity: null }],
      additions: [],
    }),
  );
  const image = { type: 'image' as const, image: Buffer.from('test') };
  const write = vi.fn();
  const { initSseResponse } = await import('../lib/aiStream.js');
  vi.mocked(initSseResponse).mockReturnValueOnce(write);
  await compareInventory(
    { end: vi.fn() } as never,
    {} as never,
    { system: visionPrompt, schema: visionSchema, userContent: [image] },
    [{ name: 'Hawk' }],
    'Drywall',
  );
  expect(call).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(call.mock.calls[0][2])).not.toMatch(/Hawk|Drywall/);
  const second = call.mock.calls[1][2].userContent;
  expect(second[0]).toEqual(image);
  expect(JSON.stringify(second)).toContain('Hawk');
  expect(JSON.stringify(second)).toContain('Drywall');
  expect(JSON.parse(write.mock.calls[0][0].text).observations[0].status).toBe('visible');
});

it('requires visual evidence and handles omissions, weak clues and duplicate additions conservatively', () => {
  const result = reconcile(
    ['Tape', 'Knife', 'Brush', 'Bag', 'Lid'].map((name) => ({ name })),
    'partial',
    {
      checks: [
        { index: 0, status: 'visible', evidence: 'white roll', quantity: 1 },
        { index: 1, status: 'possible', evidence: 'yellow handle', quantity: 1 },
        { index: 2, status: 'visible', evidence: '', quantity: 2 },
        { index: 3, status: 'probable', evidence: 'partial label', quantity: 1 },
      ],
      additions: [{ name: 'Tape', evidence: 'white roll', quantity: null }],
    },
  );
  expect(result.observations.map((o) => o.status)).toEqual([
    'visible',
    'possible',
    'uncertain',
    'probable',
    'uncertain',
  ]);
  expect(result.observations.every((o) => o.quantity === null)).toBe(true);
});

it('uses one call with current counts for text, ignoring unmentioned visual misses', async () => {
  vi.clearAllMocks();
  const write = vi.fn();
  const { initSseResponse } = await import('../lib/aiStream.js');
  vi.mocked(initSseResponse).mockReturnValueOnce(write);
  const call = vi.mocked(streamAiToWriter);
  call.mockResolvedValueOnce(
    JSON.stringify({
      checks: [
        { index: 0, status: 'stated', quantity: 4, evidence: 'zwei dazu' },
        { index: 1, status: 'missing', quantity: null, evidence: '' },
      ],
      additions: [],
    }),
  );
  await compareInventory(
    { end: vi.fn() } as never,
    {} as never,
    { system: visionPrompt, schema: visionSchema, userContent: [] },
    [{ name: 'Tape', quantity: 2 }, { name: 'Knife' }],
    'Tools',
    'Zwei Rollen dazu',
  );
  expect(call).toHaveBeenCalledTimes(1);
  expect(JSON.parse((call.mock.calls[0][2].userContent[0] as { text: string }).text)).toMatchObject({
    description: 'Zwei Rollen dazu',
    items: [{ quantity: 2 }, {}],
  });
  expect(JSON.parse(write.mock.calls[0][0].text).observations).toMatchObject([
    { status: 'stated', quantity: 4 },
    { status: 'uncertain' },
  ]);
});
