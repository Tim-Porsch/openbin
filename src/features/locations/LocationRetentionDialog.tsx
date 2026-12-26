import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionGroup } from '@/components/ui/option-group';
import { useToast } from '@/components/ui/toast';
import { useTerminology } from '@/lib/terminology';
import { getErrorMessage } from '@/lib/utils';
import type { Location } from '@/types';
import { updateLocation } from './useLocations';

const joinRoleOptions = [
  { key: 'member' as const, label: 'Mitglied' },
  { key: 'viewer' as const, label: 'Betrachter' },
];

interface LocationRetentionDialogProps {
  location: Location | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LocationRetentionDialog({ location, open, onOpenChange }: LocationRetentionDialogProps) {
  const { showToast } = useToast();
  const t = useTerminology();
  const [activityRetention, setActivityRetention] = useState(90);
  const [trashRetention, setTrashRetention] = useState(30);
  const [defaultJoinRole, setDefaultJoinRole] = useState<'member' | 'viewer'>('member');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && location) {
      setActivityRetention(location.activity_retention_days ?? 90);
      setTrashRetention(location.trash_retention_days ?? 30);
      setDefaultJoinRole(location.default_join_role ?? 'member');
      setSaving(false);
    }
  }, [open, location]);

  async function handleSave() {
    if (!location) return;
    setSaving(true);
    try {
      await updateLocation(location.id, {
        activity_retention_days: activityRetention,
        trash_retention_days: trashRetention,
        default_join_role: defaultJoinRole,
      });
      onOpenChange(false);
      showToast({ message: 'Aufbewahrungseinstellungen gespeichert', variant: 'success' });
    } catch (err) {
      showToast({ message: getErrorMessage(err, 'Aufbewahrungseinstellungen konnten nicht gespeichert werden'), variant: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Einstellungen für {t.Location}</DialogTitle>
          <DialogDescription>
            Lege Aufbewahrung und Standardwerte für Mitglieder für diesen {t.location} fest.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="activity-retention">Aufbewahrung des Aktivitätsprotokolls (Tage)</Label>
            <Input
              id="activity-retention"
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={7}
              max={365}
              value={activityRetention}
              onChange={(e) => setActivityRetention(Number(e.target.value))}
            />
            <p className="text-[11px] text-[var(--text-tertiary)]">7–365 Tage. Ältere Einträge werden automatisch gelöscht.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="trash-retention">Aufbewahrung des Papierkorbs (Tage)</Label>
            <Input
              id="trash-retention"
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={7}
              max={365}
              value={trashRetention}
              onChange={(e) => setTrashRetention(Number(e.target.value))}
            />
            <p className="text-[11px] text-[var(--text-tertiary)]">7–365 Tage. Gelöschte {t.bins} werden nach diesem Zeitraum endgültig entfernt.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Standardrolle für neue Mitglieder</Label>
            <OptionGroup
              options={joinRoleOptions}
              value={defaultJoinRole}
              onChange={setDefaultJoinRole}
            />
            <p className="text-[11px] text-[var(--text-tertiary)]">
              {defaultJoinRole === 'viewer'
                ? 'Neue Mitglieder haben nur Leserechte, bis ihre Rolle geändert wird.'
                : 'Neue Mitglieder können Inhalte erstellen und bearbeiten.'}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Abbrechen
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || activityRetention < 7 || activityRetention > 365 || trashRetention < 7 || trashRetention > 365}
          >
            {saving ? 'Wird gespeichert…' : 'Speichern'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
