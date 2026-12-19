import type { InventoryEvidence } from '@/types';

export function possiblyMissing(evidence?: Partial<InventoryEvidence>) {
  return (evidence?.missed ?? 0) >= 3 && !evidence?.confirmed;
}

export function InventoryStatus({ evidence }: { evidence?: Partial<InventoryEvidence> }) {
  if (evidence?.confirmed == null) return null;
  const status = evidence.confirmed
    ? '✓ Confirmed'
    : possiblyMissing(evidence)
      ? 'Possibly missing'
      : 'Unverified';
  const date = evidence.last_seen
    ? new Date(evidence.last_seen).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;
  return (
    <span className="block text-xs text-[var(--text-secondary)]">
      {status} · {date ? `Last seen ${date}` : 'No confirmed sighting'}
    </span>
  );
}
