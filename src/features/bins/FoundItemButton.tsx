import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api';
import { Events, notify } from '@/lib/eventBus';
import type { BinItem } from '@/types';

/** A physical sighting, as distinct from simply resetting an uncertain score. */
export function FoundItemButton({ binId, item }: { binId: string; item: Pick<BinItem, 'id' | 'name'> }) {
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function confirm() {
    setSaving(true);
    try {
      await apiFetch(`/api/bins/${binId}/inventory/missing`, {
        method: 'POST',
        body: { action: 'confirm', ids: [item.id] },
      });
      notify(Events.BINS);
      showToast({ message: `${item.name} bestätigt` });
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 409) notify(Events.BINS);
      showToast({ message: error instanceof Error ? error.message : 'Gegenstand konnte nicht bestätigt werden', variant: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" className="min-h-11 gap-1" disabled={saving}
      aria-label={`Gefunden: ${item.name}`} onClick={confirm}>
      <Check className="size-4" /> {saving ? 'Speichern…' : 'Gefunden'}
    </Button>
  );
}
