import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useTerminology } from '@/lib/terminology';
import { OVERRIDE_FIELDS } from './adminUserDetailConstants';
import type { AdminUserOverrides } from './useAdminUserOverrides';

interface AdminUserOverridesCardProps {
  overrides: AdminUserOverrides;
}

export function AdminUserOverridesCard({ overrides }: AdminUserOverridesCardProps) {
  const t = useTerminology();
  return (
    <Card>
      <CardHeader><CardTitle>Limit-Anpassungen</CardTitle></CardHeader>
      <CardContent>
        <p className="text-[13px] text-[var(--text-tertiary)] mb-3">
          Überschreibe die Tariflimits für diesen Benutzer. Leer lassen, um die Tarifstandardwerte zu verwenden.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {OVERRIDE_FIELDS.map(({ key, label, htmlId }) => {
            const displayLabel = key === 'maxBins'
              ? `Max. ${t.Bins}`
              : key === 'maxLocations'
                ? `Max. ${t.Locations}`
                : key === 'maxMembersPerLocation'
                  ? `Mitglieder pro ${t.Location}`
                  : label;
            return (
              <FormField key={key} label={displayLabel} htmlFor={htmlId}>
                <Input
                  id={htmlId}
                  type="number"
                  min={0}
                  placeholder="Tarifstandard"
                  value={overrides.overrides[key] ?? ''}
                  onChange={(e) =>
                    overrides.setOverrides((o) => ({ ...o, [key]: e.target.value ? Number(e.target.value) : null }))
                  }
                  className="h-8 text-[14px]"
                />
              </FormField>
            );
          })}
        </div>
        <div className="flex items-center gap-2 mt-4">
          <Button size="sm" onClick={overrides.handleSaveOverrides} disabled={overrides.savingOverrides}>
            {overrides.savingOverrides ? 'Speichern...' : 'Anpassungen speichern'}
          </Button>
          <Button variant="outline" size="sm" onClick={overrides.handleClearOverrides}>Alle zurücksetzen</Button>
        </div>
      </CardContent>
    </Card>
  );
}
