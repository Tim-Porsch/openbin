import { SlidersHorizontal } from 'lucide-react';
import { useMemo } from 'react';
import { Disclosure } from '@/components/ui/disclosure';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionGroup } from '@/components/ui/option-group';
import { Textarea } from '@/components/ui/textarea';
import { useTerminology } from '@/lib/terminology';
import { cn } from '@/lib/utils';
import type { ReorganizeBinsForm } from './useReorganizeBinsForm';

interface Props {
  form: ReorganizeBinsForm;
  itemCount: number;
}

interface OptionField {
  legend: string;
  options: { key: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}

export function ReorganizeBinsOptions({ form, itemCount }: Props) {
  const t = useTerminology();

  const optionFields: OptionField[] = useMemo(
    () => [
      {
        legend: 'Änderungsgrad',
        options: [
          { key: 'conservative', label: 'Leicht' },
          { key: 'moderate', label: 'Moderat' },
          { key: 'aggressive', label: 'Gründlich' },
        ],
        value: form.strictness,
        onChange: (v) => form.setStrictness(v as ReorganizeBinsForm['strictness']),
        hint: `Wie stark die KI deine ${t.bins} umstrukturieren darf`,
      },
      {
        legend: 'Gruppierung',
        options: [
          { key: 'broad', label: 'Grob' },
          { key: 'medium', label: 'Mittel' },
          { key: 'specific', label: 'Fein' },
        ],
        value: form.granularity,
        onChange: (v) => form.setGranularity(v as ReorganizeBinsForm['granularity']),
        hint: 'Wie fein Gegenstände kategorisiert werden',
      },
      {
        legend: 'Nicht zugeordnete Gegenstände',
        options: [
          { key: 'best-fit', label: 'Beste Übereinstimmung' },
          { key: 'multi-bin', label: 'In mehreren platzieren' },
          { key: 'misc-bin', label: `${t.Bin} für Sonstiges` },
        ],
        value: form.ambiguousPolicy,
        onChange: (v) => form.setAmbiguousPolicy(v as ReorganizeBinsForm['ambiguousPolicy']),
        hint: "Was mit Gegenständen passiert, die nicht gut passen",
      },
      {
        legend: 'Doppelte Gegenstände',
        options: [
          { key: 'force-single', label: `Nur eine ${t.bin}` },
          { key: 'allow', label: 'Kopien erlauben' },
        ],
        value: form.duplicates,
        onChange: (v) => form.setDuplicates(v as ReorganizeBinsForm['duplicates']),
      },
      {
        legend: 'Ausreißer-Gegenstände',
        options: [
          { key: 'force-closest', label: 'Nächstbeste Übereinstimmung' },
          { key: 'dedicated', label: `Eigene ${t.bin}` },
        ],
        value: form.outliers,
        onChange: (v) => form.setOutliers(v as ReorganizeBinsForm['outliers']),
      },
    ],
    [form, t.bin, t.bins],
  );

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
        <div>
          <Label
            htmlFor="reorg-max-bins"
            className="text-[12px] text-[var(--text-secondary)] font-medium block mb-2"
          >
            Anzahl {t.bins}
          </Label>
          <Input
            id="reorg-max-bins"
            type="number"
            min={1}
            value={form.maxBins}
            onChange={(e) => form.setMaxBins(e.target.value)}
            placeholder="Automatisch"
            aria-describedby={form.maxBinsError ? 'reorg-max-bins-error' : undefined}
            aria-invalid={!!form.maxBinsError}
          />
          {form.maxBinsError && (
            <p
              id="reorg-max-bins-error"
              className="text-[12px] text-[var(--destructive)] mt-1"
              role="alert"
            >
              {form.maxBinsError}
            </p>
          )}
        </div>

        <div>
          <Label
            htmlFor="reorg-min-items"
            className="text-[12px] text-[var(--text-secondary)] font-medium block mb-2"
          >
            Gegenstände pro {t.bin}
          </Label>
          <div className="flex gap-2">
            <Input
              id="reorg-min-items"
              type="number"
              min={1}
              value={form.minItemsPerBin}
              onChange={(e) => form.setMinItemsPerBin(e.target.value)}
              placeholder="Min."
              aria-invalid={!!form.rangeError}
            />
            <Input
              id="reorg-max-items"
              type="number"
              min={1}
              value={form.maxItemsPerBin}
              onChange={(e) => form.setMaxItemsPerBin(e.target.value)}
              placeholder="Max."
              aria-label={`Max. Gegenstände pro ${t.bin}`}
              aria-invalid={!!form.rangeError}
            />
          </div>
          {form.rangeError && (
            <p className="text-[12px] text-[var(--destructive)] mt-1" role="alert">
              {form.rangeError}
            </p>
          )}
        </div>

        <div>
          <Label
            htmlFor="reorg-notes"
            className="text-[12px] text-[var(--text-secondary)] font-medium block mb-2"
          >
            Zusätzliche Anweisungen
          </Label>
          <Textarea
            id="reorg-notes"
            value={form.userNotes}
            onChange={(e) => form.setUserNotes(e.target.value)}
            placeholder="z. B. Küchengegenstände von Garagenwerkzeug getrennt halten"
            rows={2}
          />
        </div>

        {optionFields.map((field) => (
          <fieldset key={field.legend} className="border-0 m-0 px-0 pt-0 pb-2">
            <legend
              className={cn(
                'text-[12px] text-[var(--text-secondary)] font-medium block p-0',
                !field.hint && 'mb-2',
              )}
            >
              {field.legend}
            </legend>
            {field.hint && (
              <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5 mb-2">{field.hint}</p>
            )}
            <OptionGroup
              options={field.options}
              value={field.value}
              onChange={field.onChange}
              size="sm"
            />
          </fieldset>
        ))}

        <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-tertiary)]">
          {itemCount} {itemCount === 1 ? 'Gegenstand' : 'Gegenstände'} in ausgewählten {t.bins}
        </div>
      </div>
    </Disclosure>
  );
}
