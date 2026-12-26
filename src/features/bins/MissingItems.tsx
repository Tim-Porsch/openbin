import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api';
import { Events, notify } from '@/lib/eventBus';
import { useTerminology } from '@/lib/terminology';
import type { BinItem } from '@/types';
import { FoundItemButton } from './FoundItemButton';
import { InventoryStatus } from './InventoryStatus';

export function MissingItems({
  items,
  binId,
  readOnly,
}: {
  items: BinItem[];
  binId: string;
  readOnly?: boolean;
}) {
  const t = useTerminology();
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();
  async function manage(action: 'remove' | 'restore', item?: BinItem) {
    if (saving || readOnly) return;
    const ids = item ? [item.id] : items.map((i) => i.id);
    if (
      action === 'remove' &&
      !window.confirm(
        item
          ? `„${item.name}“ aus dieser ${t.bin} entfernen?`
          : `Alle ${ids.length} möglicherweise fehlenden Gegenstände aus dieser ${t.bin} entfernen? Das kann hier nicht rückgängig gemacht werden.`,
      )
    )
      return;
    setSaving(true);
    try {
      await apiFetch(`/api/bins/${binId}/inventory/missing`, { method: 'POST', body: { action, ids } });
      notify(Events.BINS);
      showToast({
        message:
          action === 'restore'
            ? 'Im aktiven Bestand wiederhergestellt'
            : item
              ? 'Gegenstand entfernt'
              : 'Liste der möglicherweise fehlenden Gegenstände geleert',
      });
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : 'Gegenstände konnten nicht aktualisiert werden',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  }
  return (
    <details className="border-t border-[var(--border-flat)]">
      <summary className="px-3.5 py-3 text-sm cursor-pointer font-medium">
        Möglicherweise fehlend ({items.length})
      </summary>
      <div className="px-3.5 pb-3">
        <p className="text-sm text-[var(--text-secondary)]">
          „Gefunden“ vermerkt eine heutige Sichtung. „Wiederherstellen“ setzt nur den Punktestand zurück.
        </p>
        {items.map((item) => (
          <div key={item.id} className="py-3 border-b border-[var(--border-subtle)]">
            <p className="break-words">
              {item.name}
              {item.quantity != null && ` × ${item.quantity}`}
            </p>
            <InventoryStatus evidence={item.inventory} />
            {!readOnly && (
              <div className="flex flex-wrap gap-2 mt-2">
                <FoundItemButton binId={binId} item={item} />
                <Button size="sm" variant="outline" disabled={saving} onClick={() => manage('restore', item)}>
                  Wiederherstellen
                </Button>
                <Button
                  size="sm"
                  variant="destructive-ghost"
                  disabled={saving}
                  onClick={() => manage('remove', item)}
                >
                  Entfernen
                </Button>
              </div>
            )}
          </div>
        ))}
        {!readOnly && (
          <Button
            variant="destructive-outline"
            className="mt-3"
            disabled={saving}
            onClick={() => manage('remove')}
          >
            Alle leeren
          </Button>
        )}
      </div>
    </details>
  );
}
