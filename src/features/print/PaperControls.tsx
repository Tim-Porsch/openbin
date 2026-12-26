import { Checkbox } from '@/components/ui/checkbox';
import { useTerminology } from '@/lib/terminology';
import { cn } from '@/lib/utils';
import { computeLabelsPerPage, computePageSize } from './labelFormats';
import { computeLabelLayout } from './labelLayout';
import { layouts, type PaperGrid, papers } from './paper';
import { inchesToMm } from './pdfUnits';
import type { FormatState } from './usePrintPageActions';

const input =
  'h-10 min-w-0 w-full px-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-subtle)]';
const caption = 'text-[13px] text-[var(--text-secondary)]';
export function PaperControls({ format: f }: { format: FormatState }) {
  const { paper: p, updatePaper } = f;
  const { width, height } = computePageSize(f.output);
  return (
    <div className="space-y-3 mt-4">
      <div className="grid grid-cols-2 gap-3">
        <label className={caption}>
          Papiergröße
          <select
            className={input}
            value={p.size}
            onChange={(e) => updatePaper({ size: e.target.value as PaperGrid['size'] })}
          >
            {Object.keys(papers).map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <label className={caption}>
          Ränder (mm)
          <select
            className={input}
            value={p.margin}
            onChange={(e) => updatePaper({ margin: Number(e.target.value) })}
          >
            {[0, 3, 5, 7, 10, 12, 15, 20].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center justify-between gap-1">
        <span className="font-semibold text-sm">Etiketten pro Blatt</span>
        <span className={caption}>
          {inchesToMm(width)} × {inchesToMm(height)} mm
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {layouts.map(([columns, rows]) => {
          const selected = p.columns === columns && p.rows === rows;
          return (
            <button
              key={columns * rows}
              type="button"
              aria-pressed={selected}
              aria-label={`${columns * rows} pro Blatt, ${columns} Spalten mal ${rows} Zeilen`}
              onClick={() => updatePaper({ columns, rows })}
              className={cn(
                'flex flex-wrap gap-2 items-center justify-center py-2 rounded-[var(--radius-sm)] border transition-colors',
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]',
              )}
            >
              <span
                aria-hidden="true"
                className="grid h-10 gap-px border border-current"
                style={{
                  aspectRatio: width / height,
                  padding: `${(p.margin * 40) / inchesToMm(height)}px`,
                  gridTemplateColumns: `repeat(${columns},1fr)`,
                  gridTemplateRows: `repeat(${rows},1fr)`,
                }}
              >
                {Array.from({ length: columns * rows }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed thumbnail cell
                  <span key={i} className={cn('bg-current', selected ? 'opacity-80' : 'opacity-35')} />
                ))}
              </span>
              <span className="flex flex-col">
                <b className="leading-tight">{columns * rows}</b>
                <span className="text-[11px]">
                  {columns} × {rows}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(['columns', 'rows'] as const).map((field) => (
          <label key={field} className={caption}>
            {field === 'columns' ? 'Spalten' : 'Zeilen'}
            <select
              className={input}
              value={p[field]}
              onChange={(e) => updatePaper({ [field]: Number(e.target.value) })}
            >
              {Array.from({ length: 10 }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed numeric option
                <option key={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}

export function SheetOptions({ format: f }: { format: FormatState }) {
  const t = useTerminology();
  const fmt = f.output;
  const n = computeLabelsPerPage(fmt);
  const start = (fmt.startOffset ?? 0) + 1;
  const qr = f.options.showQrCode
    ? inchesToMm(
        computeLabelLayout({
          ...f.options,
          format: fmt,
          hasQrData: true,
          hasCode: true,
          hasIcon: true,
          hasColor: false,
        }).qrSizePt / 72,
      )
    : null;
  return (
    <div className="mt-3 pt-3 space-y-3 border-t border-[var(--border-subtle)] text-sm">
      <div className="font-medium tabular-nums">
        {n} pro Blatt · {inchesToMm(parseFloat(fmt.cellWidth))} × {inchesToMm(parseFloat(fmt.cellHeight))} mm
        {qr !== null && ` · QR ${qr} mm`}
      </div>
      {qr !== null && qr < 25 && (
        <output className="text-[13px] text-amber-600 dark:text-amber-400">
          Kleiner QR-Code. Teste zuerst einen Ausdruck, besonders für Links oder gewölbte Oberflächen.
        </output>
      )}
      <label htmlFor="print-cut" className="flex gap-2 items-center cursor-pointer">
        <Checkbox id="print-cut" checked={!!fmt.cutLines} onCheckedChange={(v) => f.setCuts(v === true)} />
        Schnittlinien
      </label>
      {n > 1 && (
        <>
          <div className="flex justify-between gap-2 items-center">
            <label htmlFor="sheet-start">Startposition</label>
            <select
              id="sheet-start"
              className={cn(input, 'w-auto')}
              value={start}
              onChange={(e) => f.setOffset(Number(e.target.value) - 1)}
            >
              {Array.from({ length: Math.min(n, 1000) }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed sheet position
                <option key={i} value={i + 1}>
                  {i + 1} · Zeile {Math.floor(i / fmt.columns) + 1}, Spalte {(i % fmt.columns) + 1}
                </option>
              ))}
            </select>
          </div>
          <label htmlFor="print-fill" className="flex items-center gap-2 cursor-pointer">
            <Checkbox
              id="print-fill"
              disabled={!f.single}
              checked={f.fill}
              onCheckedChange={(v) => f.setFill(v === true)}
            />
            Blatt füllen {f.fill && `(${n - start + 1} Etiketten)`}
          </label>
          {!f.single && (
            <p className={caption}>Wähle eine {t.bin} aus, um die restlichen Positionen mit ihrem Etikett zu füllen.</p>
          )}
        </>
      )}
      <p className={caption}>In tatsächlicher Größe (100 %) und ohne Druckerränder drucken.</p>
    </div>
  );
}
