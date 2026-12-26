import type { InventoryEvidence } from '@/types';

export function possiblyMissing(evidence?: Partial<InventoryEvidence>) {
  return (evidence?.missed ?? 0) >= 3 && !evidence?.confirmed;
}

export function InventoryStatus({ evidence, dateOnly = false }: { evidence?: Partial<InventoryEvidence>; dateOnly?: boolean }) {
  if (evidence?.confirmed == null) return null;
  const status = evidence.confirmed
    ? '✓ Bestätigt'
    : possiblyMissing(evidence)
      ? 'Möglicherweise fehlend'
      : evidence.likelihood === 'probable'
        ? 'Wahrscheinlicher Treffer'
        : evidence.likelihood === 'possible'
          ? 'Möglicher Treffer'
          : 'Unbestätigt';
  const date = evidence.last_seen
    ? new Date(evidence.last_seen).toLocaleDateString('de-DE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;
  return (
    <span className="block text-xs text-[var(--text-secondary)]">
      {!dateOnly && `${status}${evidence.missed ? ` · ${evidence.missed} Pkt.` : ''} · `}
      {date ? `Zuletzt gesehen ${date}` : 'Keine bestätigte Sichtung'}
    </span>
  );
}
