import { Monitor, Moon, Sun } from 'lucide-react';
import type { OptionGroupOption } from '@/components/ui/option-group';
import { OptionGroup } from '@/components/ui/option-group';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  ITEM_PAGE_SIZE_OPTIONS,
  type PageSizeValue,
  setItemPageSize,
  useItemPageSize,
} from '@/features/bins/useItemPageSize';
import { useTerminology } from '@/lib/terminology';
import type { ThemePreference } from '@/lib/theme';
import { useTheme } from '@/lib/theme';
import { useUserPreferences } from '@/lib/userPreferences';
import { SettingsPageHeader } from '../SettingsPageHeader';
import { SettingsRow } from '../SettingsRow';
import { SettingsSection } from '../SettingsSection';

const themeOptions: OptionGroupOption<ThemePreference>[] = [
  { key: 'light', label: 'Hell', icon: Sun },
  { key: 'dark', label: 'Dunkel', icon: Moon },
  { key: 'auto', label: 'Auto', icon: Monitor },
];

function formatPageSizeLabel(v: PageSizeValue): string {
  return v === 'all' ? 'Alle auf einer Seite' : `${v} pro Seite`;
}

const ITEM_PAGE_SIZE_SELECT_OPTIONS = ITEM_PAGE_SIZE_OPTIONS.map((v) => ({
  value: v,
  label: formatPageSizeLabel(v),
}));

export function PreferencesSection() {
  const { preference, setThemePreference } = useTheme();
  const { preferences, updatePreferences } = useUserPreferences();
  const { pageSize: itemPageSize } = useItemPageSize();
  const t = useTerminology();

  return (
    <>
      <SettingsPageHeader
        title="Allgemein"
        description="Passe dein Erlebnis an."
      />

      <SettingsSection label="Darstellung">
        <SettingsRow
          label="Design"
          control={
            <OptionGroup
              options={themeOptions}
              value={preference}
              onChange={setThemePreference}
              iconOnly
            />
          }
        />
      </SettingsSection>

      <SettingsSection label="Anzeige" dividerAbove>
        <SettingsRow
          label={`Gegenstände pro ${t.bin}-Seite`}
          description={`Anzahl der Gegenstände vor der Seitenaufteilung. Wähle „Alle auf einer Seite“, um die Seitenaufteilung zu deaktivieren.`}
          control={
            <Select<PageSizeValue>
              value={itemPageSize}
              options={ITEM_PAGE_SIZE_SELECT_OPTIONS}
              onChange={setItemPageSize}
              ariaLabel={`Gegenstände pro ${t.bin}-Seite`}
              size="sm"
              align="right"
            />
          }
        />
      </SettingsSection>

      <SettingsSection label="Tastatur" dividerAbove>
        <SettingsRow
          label="Tastenkürzel"
          description={
            <span>
              Press{' '}
              <kbd className="inline-flex items-center justify-center min-w-[20px] h-5 px-1 rounded-[var(--radius-sm)] bg-[var(--bg-input)] font-mono text-[var(--text-xs)] text-[var(--text-secondary)] leading-none">
                ?
              </kbd>{' '}
              öffnen, um alle Tastenkürzel zu sehen
            </span>
          }
          control={
            <Switch
              checked={preferences.keyboard_shortcuts_enabled}
              onCheckedChange={(checked) =>
                updatePreferences({ keyboard_shortcuts_enabled: checked })
              }
            />
          }
        />
      </SettingsSection>

      <SettingsSection label="Nutzung erfassen" dividerAbove>
        <SettingsRow
          label="QR-Code scannen"
          description="Einen Nutzungspunkt erfassen, wenn du einen QR-Code scannst"
          border={false}
          control={
            <Switch
              checked={preferences.usage_tracking_scan}
              onCheckedChange={(checked) => updatePreferences({ usage_tracking_scan: checked })}
            />
          }
        />
        <SettingsRow
          label="Manuelle Code-Suche"
          description={`Erfassen, wenn du eine ${t.bin} über die Eingabe ihres Codes nachschlägst`}
          border={false}
          control={
            <Switch
              checked={preferences.usage_tracking_manual_lookup}
              onCheckedChange={(checked) => updatePreferences({ usage_tracking_manual_lookup: checked })}
            />
          }
        />
        <SettingsRow
          label={`${t.bin} ansehen`}
          description={`Erfassen, jedes Mal wenn du die Detailseite einer ${t.bin} öffnest`}
          border={false}
          control={
            <Switch
              checked={preferences.usage_tracking_view}
              onCheckedChange={(checked) => updatePreferences({ usage_tracking_view: checked })}
            />
          }
        />
        <SettingsRow
          label={`${t.bin} bearbeiten`}
          description={`Erfassen, wenn du den Inhalt oder die Metadaten einer ${t.bin} änderst`}
          border={false}
          control={
            <Switch
              checked={preferences.usage_tracking_modify}
              onCheckedChange={(checked) => updatePreferences({ usage_tracking_modify: checked })}
            />
          }
        />
        <SettingsRow
          label="Standard-Detaillierung"
          description="Anfängliche Zoomstufe der Nutzungs-Heatmap"
          border={false}
          control={
            <OptionGroup
              options={[
                { key: 'daily' as const, label: 'Tag' },
                { key: 'weekly' as const, label: 'Woche' },
                { key: 'monthly' as const, label: 'Monat' },
              ]}
              value={preferences.usage_granularity}
              onChange={(v) => updatePreferences({ usage_granularity: v })}
              size="sm"
            />
          }
        />
      </SettingsSection>
    </>
  );
}
