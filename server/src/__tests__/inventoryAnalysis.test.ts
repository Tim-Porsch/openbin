import { expect, it, vi } from 'vitest';
import { streamAiToWriter } from '../lib/aiStream.js';
import { compareInventory, reconcile, visionPrompt, visionSchema } from '../lib/inventoryAnalysis.js';

vi.mock('../lib/aiStream.js', () => ({ streamAiToWriter: vi.fn(), initSseResponse: () => vi.fn() }));

it('isolates vision from the stored item names and matching from image data', async () => {
  const call = vi.mocked(streamAiToWriter);
  call
    .mockResolvedValueOnce(
      JSON.stringify({
        coverage: 'partial',
        objects: [{ name: 'metal tool', quantity: null, empty: false }],
      }),
    )
    .mockResolvedValueOnce(JSON.stringify({ matches: [{ object: 0, item: 0, confidence: 'match' }] }));
  const res = { end: vi.fn() };
  await compareInventory(
    res as never,
    {} as never,
    {
      system: visionPrompt,
      schema: visionSchema,
      userContent: [{ type: 'image', image: Buffer.from('test') }],
    },
    [{ name: 'Hawk' }],
  );
  expect(call).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(call.mock.calls[0][2])).not.toContain('Hawk');
  const second = call.mock.calls[1][2].userContent;
  expect(JSON.stringify(second)).toContain('Hawk');
  expect(JSON.stringify(second)).toContain('metal tool');
  expect(second).toEqual([{ type: 'text', text: expect.any(String) }]);
  expect(res.end).toHaveBeenCalled();
});

it('prevents partial views from changing quantities or ambiguous matches from confirming items', () => {
  const result = reconcile(
    [{ name: 'Tape' }, { name: 'Knife' }, { name: 'Brush' }],
    {
      coverage: 'partial',
      objects: [
        { name: 'roll', quantity: 1, empty: false },
        { name: 'tool', quantity: null, empty: false },
      ],
    },
    {
      matches: [
        { object: 0, item: 0, confidence: 'match' },
        { object: 1, item: 1, confidence: 'uncertain' },
      ],
    },
  );
  expect(result.observations.map((o) => o.status)).toEqual(['visible', 'uncertain', 'missing']);
  expect(result.observations[0].quantity).toBeNull();
});
