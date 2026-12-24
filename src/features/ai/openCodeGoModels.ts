import type { OpenCodeGoModel } from '@/types';

export interface OpenCodeGoModelBadge {
  label: string;
  tone: 'accent' | 'success' | 'muted' | 'default';
}

/** Readable label for a model — name plus id when the two differ. */
export function formatOpenCodeGoModelLabel(model: Pick<OpenCodeGoModel, 'id' | 'name'>): string {
  const name = model.name?.trim() ?? '';
  const id = model.id?.trim() ?? '';
  if (name && id && name !== id) return `${name} (${id})`;
  return name || id;
}

/** Small capability badges shown in the picker and model info line. */
export function getOpenCodeGoModelBadges(model: Pick<OpenCodeGoModel, 'vision' | 'tools' | 'free'>): OpenCodeGoModelBadge[] {
  const badges: OpenCodeGoModelBadge[] = [];
  badges.push(model.vision ? { label: 'Vision', tone: 'accent' } : { label: 'No vision', tone: 'muted' });
  if (model.tools) badges.push({ label: 'Tools', tone: 'default' });
  if (model.free) badges.push({ label: 'Free', tone: 'success' });
  return badges;
}

export function findOpenCodeGoModel(
  models: OpenCodeGoModel[],
  modelId: string | null | undefined,
): OpenCodeGoModel | undefined {
  if (!modelId) return undefined;
  return models.find((m) => m.id === modelId);
}

function trimDecimals(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.?0+$/, '');
}

export function formatContextLimit(limit: number): string {
  if (limit >= 1_000_000) return `${trimDecimals(limit / 1_000_000, 2)}M`;
  if (limit >= 1_000) return `${trimDecimals(limit / 1_000, 1)}K`;
  return String(limit);
}

/** Compatibility warnings shown for models that limit some OpenBin features. */
export function getOpenCodeGoModelWarnings(
  model: Pick<OpenCodeGoModel, 'vision' | 'structuredOutput'>,
): string[] {
  const warnings: string[] = [];
  if (!model.vision) {
    warnings.push('No image input — photo analysis requires a vision-capable model.');
  }
  if (!model.structuredOutput) {
    warnings.push('May not support structured output — some AI features can be less reliable.');
  }
  return warnings;
}

export function matchesOpenCodeGoModelQuery(model: OpenCodeGoModel, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    model.id.toLowerCase().includes(q) ||
    model.name.toLowerCase().includes(q) ||
    (model.description?.toLowerCase().includes(q) ?? false)
  );
}
