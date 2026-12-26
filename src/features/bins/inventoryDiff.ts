import type { BinItem } from '@/types';

type Observation = {
  index: number;
  name: string;
  evidence?: string;
  status:
    | 'stated'
    | 'removed'
    | 'probable'
    | 'possible'
    | 'visible'
    | 'new'
    | 'missing'
    | 'empty'
    | 'uncertain';
  quantity: number | null;
};
export type Comparison = { coverage?: 'partial' | 'full'; observations: Observation[] };
export type InventoryChoice = {
  quantityInput?: string;
  previousQuantity?: number | null;
  removal?: boolean;
  likelihood?: 'probable' | 'possible';
  evidence?: string;
  id?: string;
  name: string;
  quantity: number | null;
  label: string;
  selected: boolean;
};
const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const count = (n: number | null) => (n !== null && Number.isInteger(n) && n > 0 && n <= 999999 ? n : null);

export function inventoryDiff(
  items: BinItem[],
  result: Comparison,
  checkedOut: Set<string>,
  textOnly = false,
) {
  const rows = result.observations;
  if (
    !Array.isArray(rows) ||
    rows.some((r) => !r || typeof r.name !== 'string' || !Number.isInteger(r.index))
  )
    throw new Error('Ungültiger Vergleich. Versuche es erneut.');
  const names = new Set(items.map((i) => key(i.name)));
  const choices: InventoryChoice[] = [];
  const unchanged: (BinItem & { evidence?: string })[] = [];
  const confirmed: string[] = [];
  const probable: string[] = [];
  const possible: string[] = [];
  const missing: string[] = [];
  const checked: string[] = [];
  for (const r of rows) {
    if (r.status !== 'new' || r.index !== -1 || !key(r.name) || names.has(key(r.name)) || r.name.length > 500)
      continue;
    names.add(key(r.name));
    const quantity = count(r.quantity);
    choices.push({
      name: r.name.trim(),
      evidence: r.evidence,
      quantity,
      label: quantity ? `Menge ${quantity}` : '',
      selected: true,
    });
  }
  items.forEach((item, index) => {
    const matches = rows.filter((r) => r.index === index);
    const r = matches[0];
    if (textOnly && !['stated', 'removed'].includes(r?.status)) return;
    if (checkedOut.has(item.id)) {
      checked.push(item.name);
    } else if (matches.length !== 1 || key(r.name) !== key(item.name)) {
      choices.push({ ...item, label: '', quantity: null, selected: false });
    } else if (r.status === 'removed') {
      choices.push({
        ...item,
        removal: true,
        label: '',
        evidence: r.evidence,
        quantity: null,
        selected: true,
      });
    } else if (r.status === 'probable' || r.status === 'possible') {
      (r.status === 'probable' ? probable : possible).push(item.id);
      choices.push({
        ...item,
        label: '',
        quantity: null,
        selected: false,
        likelihood: r.status,
        evidence: r.evidence,
      });
    } else if (r.status === 'missing' || r.status === 'empty') {
      if (r.status === 'missing') missing.push(item.id);
      choices.push({
        ...item,
        evidence: r.evidence,
        label: r.status === 'empty' ? 'Sieht leer aus' : '',
        quantity: null,
        selected: false,
      });
    } else if (r.status === 'visible' || r.status === 'stated') {
      confirmed.push(item.id);
      const quantity = count(r.quantity);
      if (
        quantity !== null &&
        quantity !== item.quantity &&
        !(r.status === 'visible' && quantity === 1 && item.quantity === null)
      ) {
        choices.push({
          ...item,
          previousQuantity: item.quantity,
          quantity,
          evidence: r.evidence,
          label: `${item.quantity ?? 'Unbestimmt'} → ${quantity}`,
          selected: true,
        });
      } else unchanged.push({ ...item, evidence: r.evidence });
    } else choices.push({ ...item, label: '', quantity: null, selected: false });
  });
  return {
    choices,
    unchanged,
    checked,
    evidence: {
      coverage: result.coverage === 'full' ? 'full' : 'partial',
      confirmed,
      probable,
      possible,
      missing,
    },
  };
}
