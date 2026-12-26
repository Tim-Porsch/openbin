import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { useAppSettings } from '@/lib/appSettings';
import { SettingsPageHeader } from '../SettingsPageHeader';
import { SettingsSection } from '../SettingsSection';
import { SavedBadge, useSavedFlash } from '../useSavedFlash';

const TERM_ROWS = [
  { key: 'termBin', singular: 'Kiste', plural: 'Kisten', hint: 'Ein Behälter für Gegenstände' },
  { key: 'termLocation', singular: 'Standort', plural: 'Standorte', hint: 'Der übergeordnete Arbeitsbereich' },
  { key: 'termArea', singular: 'Bereich', plural: 'Bereiche', hint: 'Ein Abschnitt innerhalb eines Standorts' },
] as const;

export function PersonalizationSection() {
  const { settings, updateSettings, resetSettings } = useAppSettings();
  const { saved, flash } = useSavedFlash();

  return (
    <>
      <SettingsPageHeader
        title="Personalisierung"
        description="Benennung und Branding für deinen Arbeitsbereich anpassen."
        action={<SavedBadge visible={saved} />}
      />

      <SettingsSection label="App-Name">
        <FormField label="Name des Arbeitsbereichs" htmlFor="app-name" hint="Wird in der Kopfzeile und im Browser-Tab angezeigt.">
          <Input
            id="app-name"
            value={settings.appName}
            onChange={(e) => updateSettings({ appName: e.target.value })}
            onBlur={flash}
            placeholder="OpenBin"
          />
        </FormField>
      </SettingsSection>

      <SettingsSection
        label="Eigene Begriffe"
        dividerAbove
        description="Benenne Kernbegriffe passend zu deinem Workflow um. Einzahl und Mehrzahl werden in der gesamten Oberfläche verwendet."
      >
        <div className="flex flex-col gap-4">
          {TERM_ROWS.map(({ key, singular, plural, hint }) => {
            const raw = settings[key];
            const parts = raw ? raw.split('|') : ['', ''];
            return (
              <div key={key} className="grid grid-cols-1 gap-2 sm:grid-cols-[160px_1fr_1fr] sm:items-start">
                <div className="flex flex-col gap-0.5 sm:pt-2">
                  <span className="settings-field-label">{singular}</span>
                  <span className="settings-hint">{hint}</span>
                </div>
                <Input
                  value={parts[0] || ''}
                  onChange={(e) => {
                    const newSingular = e.target.value;
                    const newPlural = parts[1] || '';
                    updateSettings({ [key]: newSingular || newPlural ? `${newSingular}|${newPlural}` : '' });
                  }}
                  onBlur={flash}
                  placeholder={singular}
                  aria-label={`${singular} – Einzahl`}
                />
                <Input
                  value={parts[1] || ''}
                  onChange={(e) => {
                    const newSingular = parts[0] || '';
                    const newPlural = e.target.value;
                    updateSettings({ [key]: newSingular || newPlural ? `${newSingular}|${newPlural}` : '' });
                  }}
                  onBlur={flash}
                  placeholder={plural}
                  aria-label={`${plural} – Mehrzahl`}
                />
              </div>
            );
          })}
        </div>
      </SettingsSection>

      <div className="pt-2">
        <Button variant="outline" onClick={resetSettings}>
          <RotateCcw className="h-4 w-4 mr-2" />
          Auf Standard zurücksetzen
        </Button>
      </div>
    </>
  );
}
