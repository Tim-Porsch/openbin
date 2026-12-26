import {
  Check,
  ChevronDown,
  LayoutGrid,
  RectangleHorizontal,
  RectangleVertical,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { OptionGroup } from '@/components/ui/option-group';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { computeLabelsPerPage, filterLabelFormats } from './labelFormats';
import { PaperControls, SheetOptions } from './PaperControls';
import { inchesToMm } from './pdfUnits';
import type { FormatState } from './usePrintPageActions';
import { CUSTOM_FIELDS } from './usePrintPageActions';

interface LabelFormatCardProps {
  format: FormatState;
  expanded: boolean;
  onExpandedChange: (v: boolean) => void;
}

/** Tiny grid thumbnail showing the column×row layout of a format. */
function FormatThumbnail({ columns, perPage }: { columns: number; perPage: number }) {
  const isLarge = perPage === 1;
  const cells = Math.min(perPage, 12);
  return (
    <div
      className="grid gap-[1px] shrink-0"
      style={{
        gridTemplateColumns: `repeat(${columns}, 1fr)`,
        width: isLarge ? 18 : 20,
        height: isLarge ? 14 : 16,
      }}
      aria-hidden
    >
      {Array.from({ length: cells }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static thumbnail grid
        <div key={i} className="rounded-[0.5px] bg-[var(--text-tertiary)] opacity-40" />
      ))}
    </div>
  );
}

export function LabelFormatCard({ format: f, expanded, onExpandedChange }: LabelFormatCardProps) {
  const [formatSearch, setFormatSearch] = useState('');
  const [presetName, setPresetName] = useState('');
  const [showSaveInput, setShowSaveInput] = useState(false);
  const { showToast } = useToast();
  const filteredFormats = useMemo(() => filterLabelFormats(formatSearch), [formatSearch]);

  const mode =
    f.customState.customizing || f.formatKey.startsWith('custom-')
      ? 'custom'
      : f.formatKey === 'paper'
        ? 'paper'
        : 'stickers';
  function handleSave() {
    if (!presetName.trim()) return;
    f.handleSavePreset(presetName);
    showToast({ message: `Vorlage „${presetName.trim()}“ gespeichert`, variant: 'success' });
    setPresetName('');
    setShowSaveInput(false);
  }

  return (
    <Card>
      <CardContent>
        <button
          type="button"
          className="row-spread w-full"
          aria-expanded={expanded}
          onClick={() => onExpandedChange(!expanded)}
        >
          <div className="row">
            <LayoutGrid className="h-4 w-4 text-[var(--text-tertiary)]" />
            <Label className="text-[15px] font-semibold text-[var(--text-primary)] pointer-events-none">
              Etikettenformat
            </Label>
            {!expanded && (
              <span className="text-[13px] text-[var(--text-tertiary)]">({f.baseFormat.name})</span>
            )}
          </div>
          <ChevronDown
            className={cn(
              'h-5 w-5 text-[var(--text-tertiary)] transition-transform duration-200',
              expanded && 'rotate-180',
            )}
          />
        </button>

        {expanded && (
          <>
            <div className="mt-3 flex rounded-[var(--radius-sm)] p-1 bg-[var(--bg-input)]">
              {(['paper', 'stickers', 'custom'] as const).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={mode === key}
                  onClick={() => {
                    if (mode !== key) {
                      setFormatSearch('');
                      f.chooseMode(key);
                    }
                  }}
                  className={cn(
                    'flex-1 rounded-[var(--radius-sm)] text-[13px] font-medium px-1 min-h-10',
                    mode === key
                      ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                      : 'text-[var(--text-secondary)]',
                  )}
                >
                  {key === 'paper' ? 'Papier' : key === 'stickers' ? 'Aufkleber' : 'Eigenes'}
                </button>
              ))}
            </div>
            {mode === 'paper' && <PaperControls format={f} />}
            {mode === 'stickers' && (
              <div className="relative mt-3">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)] pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Nach Avery-Produktnummer suchen..."
                    value={formatSearch}
                    onChange={(e) => setFormatSearch(e.target.value)}
                    className="w-full h-9 rounded-[var(--radius-sm)] bg-[var(--bg-input)] pl-9 pr-8 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:ring-2 focus:ring-[var(--accent)]/30 transition-shadow"
                  />
                  {formatSearch && (
                    <button
                      type="button"
                      onClick={() => setFormatSearch('')}
                      aria-label="Suche löschen"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-[var(--radius-lg)] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
            )}
            {mode === 'custom' && f.savedPresets.length > 0 && (
              <div className="space-y-1 mt-2">
                <span className="text-[12px] text-[var(--text-tertiary)] font-medium px-3">
                  Gespeicherte Vorlagen
                </span>
                {f.savedPresets.map((fmt) => {
                  const perPage = computeLabelsPerPage(fmt);
                  return (
                    <div key={fmt.key} className="flex items-center group">
                      <button
                        type="button"
                        className="flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 flex-1 min-w-0 text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] transition-colors"
                        onClick={() => f.handleFormatChange(fmt.key)}
                      >
                        <div
                          className={cn(
                            'h-5 w-5 shrink-0 rounded-full border-2 transition-all duration-200 flex items-center justify-center',
                            f.formatKey === fmt.key
                              ? 'bg-[var(--accent)] border-[var(--accent)]'
                              : 'border-[var(--text-tertiary)]',
                          )}
                        >
                          {f.formatKey === fmt.key && (
                            <Check
                              className="h-3 w-3 text-[var(--text-on-accent)] animate-check-pop"
                              strokeWidth={3}
                            />
                          )}
                        </div>
                        <FormatThumbnail columns={fmt.columns} perPage={perPage} />
                        <div className="min-w-0 truncate">
                          <span className="text-[15px] text-[var(--text-primary)]">{fmt.name}</span>
                          <span className="text-[13px] text-[var(--text-tertiary)] ml-2">
                            {f.displayUnit === 'mm'
                              ? `${inchesToMm(parseFloat(String(fmt.cellWidth).replace(/in$/, '')))}mm × ${inchesToMm(parseFloat(String(fmt.cellHeight).replace(/in$/, '')))}mm`
                              : `${fmt.cellWidth} × ${fmt.cellHeight}`}
                          </span>
                        </div>
                      </button>
                      <Tooltip content={`${fmt.name} löschen`}>
                        <button
                          type="button"
                          className="shrink-0 p-2 mr-1 rounded-[var(--radius-sm)] text-[var(--text-tertiary)] hover:text-[var(--destructive)] hover:bg-[var(--bg-hover)] transition-colors"
                          onClick={() => f.handleDeletePreset(fmt.key)}
                          aria-label={`${fmt.name} löschen`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </Tooltip>
                    </div>
                  );
                })}
              </div>
            )}

            {mode === 'stickers' &&
              (filteredFormats.length > 0 ? (
                <div
                  className={cn(
                    'space-y-1 mt-2',
                    f.savedPresets.length > 0 && 'pt-2 border-t border-[var(--border-subtle)]',
                  )}
                >
                  {filteredFormats.map((fmt) => {
                    const perPage = computeLabelsPerPage(fmt);
                    return (
                      <button
                        type="button"
                        key={fmt.key}
                        className="flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2.5 w-full text-left hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] transition-colors"
                        onClick={() => f.handleFormatChange(fmt.key)}
                      >
                        <div
                          className={cn(
                            'h-5 w-5 shrink-0 rounded-full border-2 transition-all duration-200 flex items-center justify-center',
                            f.formatKey === fmt.key
                              ? 'bg-[var(--accent)] border-[var(--accent)]'
                              : 'border-[var(--text-tertiary)]',
                          )}
                        >
                          {f.formatKey === fmt.key && (
                            <Check
                              className="h-3 w-3 text-[var(--text-on-accent)] animate-check-pop"
                              strokeWidth={3}
                            />
                          )}
                        </div>
                        <FormatThumbnail columns={fmt.columns} perPage={perPage} />
                        <div className="min-w-0">
                          <span className="text-[15px] text-[var(--text-primary)]">{fmt.name}</span>
                          <span className="text-[13px] text-[var(--text-tertiary)] ml-2">
                            {perPage > 1 ? `${perPage} pro Seite` : 'einzelnes Etikett'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[13px] text-[var(--text-tertiary)] py-6 text-center">
                  Keine passenden Etikettenformate
                </p>
              ))}

            {/* Orientation toggle */}
            <div className="flex flex-wrap items-center gap-1 mt-3 pt-3 border-t border-[var(--border-subtle)] px-1">
              <span className="text-[12px] text-[var(--text-secondary)] font-medium mr-2">Ausrichtung</span>
              <OptionGroup
                options={[
                  { key: 'landscape' as const, label: 'Querformat', icon: RectangleHorizontal },
                  { key: 'portrait' as const, label: 'Hochformat', icon: RectangleVertical },
                ]}
                value={f.effectiveOrientation}
                onChange={(v) => v !== f.effectiveOrientation && f.toggleOrientation()}
                renderContent={(opt) => {
                  const Icon = opt.icon;
                  return (
                    <span className="flex items-center justify-center gap-1.5">
                      {Icon && <Icon className={opt.key === 'landscape' ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5'} />}
                      {opt.label}
                    </span>
                  );
                }}
              />
            </div>

            {mode === 'custom' && (
              <>
                <div data-tour="print-preset" className="mt-3 pt-3 border-t border-[var(--border-subtle)]">
                  <label
                    htmlFor="customize-dimensions"
                    className="flex items-center gap-3 px-3 py-1 cursor-pointer"
                  >
                    <Checkbox
                      id="customize-dimensions"
                      checked={f.customState.customizing}
                      onCheckedChange={f.toggleCustomize}
                    />
                    <span className="text-[15px] text-[var(--text-primary)]">Abmessungen anpassen</span>
                  </label>
                </div>

                {f.customState.customizing && (
                  <>
                    <div className="flex items-center gap-1 mt-3 px-1">
                      <span className="text-[12px] text-[var(--text-secondary)] font-medium mr-2">Einheiten</span>
                      <OptionGroup
                        options={[
                          { key: 'in' as const, label: 'Zoll' },
                          { key: 'mm' as const, label: 'mm' },
                        ]}
                        value={f.displayUnit}
                        onChange={(v) => f.updateDisplayUnit(v)}
                        size="sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-3 px-1">
                      {CUSTOM_FIELDS.map((field) => {
                        const unitSuffix = field.isDimensional ? ` (${f.displayUnit})` : '';
                        const step =
                          f.displayUnit === 'mm' && field.isDimensional ? field.stepMm : field.stepIn;
                        const min =
                          f.displayUnit === 'mm' && field.isDimensional
                            ? String(inchesToMm(field.minIn))
                            : String(field.minIn);
                        return (
                          <div key={field.key} className="flex flex-col gap-1">
                            <label
                              htmlFor={`custom-field-${field.key}`}
                              className="text-[12px] text-[var(--text-secondary)] font-medium"
                            >
                              {field.label}
                              {unitSuffix}
                            </label>
                            <input
                              id={`custom-field-${field.key}`}
                              type="number"
                              step={step}
                              min={min}
                              max={field.max}
                              value={f.getOverrideValue(field.key)}
                              onChange={(e) => f.updateOverride(field.key, e.target.value)}
                              className="h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
                            />
                          </div>
                        );
                      })}
                    </div>

                    {showSaveInput ? (
                      <div className="row mt-3 px-1">
                        <input
                          type="text"
                          placeholder="Vorlagenname"
                          value={presetName}
                          onChange={(e) => setPresetName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                          className="h-9 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[14px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
                        />
                        <Button
                          size="sm"
                          onClick={handleSave}
                          disabled={!presetName.trim()}
                          className="h-9 px-3"
                        >
                          Speichern
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowSaveInput(false);
                            setPresetName('');
                          }}
                          className="h-9 px-2.5 text-[var(--text-tertiary)]"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowSaveInput(true)}
                        className="mt-3 mx-1 text-[13px] text-[var(--accent)] h-9 px-3"
                      >
                        <Save className="h-4 w-4 mr-1.5" />
                        Als Vorlage speichern
                      </Button>
                    )}
                  </>
                )}
              </>
            )}
            {f.labels && <SheetOptions format={f} />}
          </>
        )}
      </CardContent>
    </Card>
  );
}
