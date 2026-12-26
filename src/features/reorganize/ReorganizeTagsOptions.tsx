import { SlidersHorizontal } from 'lucide-react';
import { Disclosure } from '@/components/ui/disclosure';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionGroup } from '@/components/ui/option-group';
import { Textarea } from '@/components/ui/textarea';
import { useTerminology } from '@/lib/terminology';
import type { ReorganizeTagsForm } from './useReorganizeTagsForm';

interface Props {
  form: ReorganizeTagsForm;
}

export function ReorganizeTagsOptions({ form }: Props) {
  const t = useTerminology();
  const changeLevelHints: Record<string, string> = {
    additive: `Tags an ${t.bins} hinzufügen oder entfernen – das Vokabular bleibt unverändert`,
    moderate: 'Außerdem Tags umbenennen, Duplikate zusammenführen und übergeordnete Tags vorschlagen',
    full: 'Starke Umstrukturierung – breit zusammenführen und Fehl-Tags entfernen',
  };

  return (
    <Disclosure
      label={
        <span className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--text-tertiary)]" />
          <Label className="text-[15px] font-semibold text-[var(--text-primary)] pointer-events-none">
            Optionen
          </Label>
        </span>
      }
    >
      <div className="space-y-5">
        <fieldset className="border-0 m-0 px-0 pt-0 pb-2">
          <legend className="text-[12px] text-[var(--text-secondary)] font-medium block p-0">
            Änderungsgrad
          </legend>
          <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5 mb-2">
            {changeLevelHints[form.changeLevel]}
          </p>
          <OptionGroup
            options={[
              { key: 'additive', label: 'Additiv' },
              { key: 'moderate', label: 'Moderat' },
              { key: 'full', label: 'Vollständig' },
            ]}
            value={form.changeLevel}
            onChange={(v) => form.setChangeLevel(v as ReorganizeTagsForm['changeLevel'])}
            size="sm"
          />
        </fieldset>

        <fieldset className="border-0 m-0 px-0 pt-0 pb-2">
          <legend className="text-[12px] text-[var(--text-secondary)] font-medium block mb-2 p-0">
            Tag-Granularität
          </legend>
          <OptionGroup
            options={[
              { key: 'broad', label: 'Grob' },
              { key: 'medium', label: 'Mittel' },
              { key: 'specific', label: 'Fein' },
            ]}
            value={form.granularity}
            onChange={(v) => form.setGranularity(v as ReorganizeTagsForm['granularity'])}
            size="sm"
          />
        </fieldset>

        <div>
          <Label
            htmlFor="tag-max"
            className="text-[12px] text-[var(--text-secondary)] font-medium block mb-2"
          >
            Max. Tags pro {t.bin}
          </Label>
          <Input
            id="tag-max"
            type="number"
            min={1}
            max={10}
            value={form.maxTagsPerBin}
            onChange={(e) => form.setMaxTagsPerBin(e.target.value)}
            placeholder="Automatisch"
          />
        </div>

        <div>
          <Label
            htmlFor="tag-notes"
            className="text-[12px] text-[var(--text-secondary)] font-medium block mb-2"
          >
            Zusätzliche Anweisungen
          </Label>
          <Textarea
            id="tag-notes"
            value={form.userNotes}
            onChange={(e) => form.setUserNotes(e.target.value)}
            placeholder="z. B. Küchenkategorien betonen"
            rows={2}
          />
        </div>
      </div>
    </Disclosure>
  );
}
