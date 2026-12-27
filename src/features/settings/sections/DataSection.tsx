import { Clock, Download, Trash2, Upload } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LocationSelectList } from '@/features/locations/LocationSelectList';
import { useLocationList } from '@/features/locations/useLocations';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';

import type { Location } from '@/types';
import { SettingsPageHeader } from '../SettingsPageHeader';
import { SettingsRadioCard } from '../SettingsRadioCard';
import { SettingsRow } from '../SettingsRow';
import { SettingsSection } from '../SettingsSection';
import { useDataSectionActions } from '../useDataSectionActions';

function StepLabel({
  step,
  total,
  id,
  children,
}: {
  step: number;
  total: number;
  id?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--bg-active)] text-[var(--text-xs)] font-semibold tabular-nums text-[var(--text-secondary)]"
      >
        {step}
      </span>
      <span id={id} className="settings-subheading">
        {children}
        <span className="sr-only"> (Schritt {step} von {total})</span>
      </span>
    </div>
  );
}

function LocationPickerSection({
  locations,
  value,
  onChange,
}: {
  locations: Location[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const t = useTerminology();
  if (locations.length <= 1) return null;
  return (
    <div className="space-y-2">
      <span className="settings-subheading">{t.Location}</span>
      <div className="max-h-40 overflow-y-auto">
        <LocationSelectList locations={locations} value={value} onChange={onChange} />
      </div>
    </div>
  );
}

export function DataSection() {
  const navigate = useNavigate();
  const { activeLocationId } = useAuth();
  const t = useTerminology();

  const actions = useDataSectionActions();
  const {
    fileInputRef,
    exportDialogOpen,
    setExportDialogOpen,
    exportFormat,
    setExportFormat,
    exporting,
    importDialogOpen,
    setImportDialogOpen,
    importFormat,
    setImportFormat,
    importMode,
    setImportMode,
    pendingData,
    csvPending,
    zipPending,
    importing,
    importPreview: dryRunPreview,
    handleExport,
    handleImportFileClick,
    handleImportFileSelected,
    handleConfirmImport,
    resetImportState,
  } = actions;

  const { locations } = useLocationList();
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(activeLocationId ?? null);

  const activeLocation = locations.find((l) => l.id === activeLocationId);
  const selectedLocation = locations.find((l) => l.id === selectedLocationId);
  const selectedLocationName = selectedLocation?.name ?? `Aktueller ${t.Location}`;

  const hasImportFile =
    (importFormat === 'zip' && zipPending != null) ||
    (importFormat === 'json' && pendingData != null) ||
    (importFormat === 'csv' && csvPending != null);

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  const importSummary = dryRunPreview
    ? null
    : importFormat === 'zip' && zipPending
      ? `${zipPending.file.name} (${formatFileSize(zipPending.file.size)})`
      : importFormat === 'json' && pendingData
        ? `${pendingData.bins.length} ${pendingData.bins.length === 1 ? t.Bin : t.Bins} gefunden`
        : importFormat === 'csv' && csvPending
          ? `${csvPending.bins} ${csvPending.bins === 1 ? t.Bin : t.Bins} mit ${csvPending.items} ${csvPending.items === 1 ? 'Gegenstand' : 'Gegenständen'} gefunden`
          : null;

  return (
    <>
      <SettingsPageHeader
        title="Daten"
        description="Exportiere, importiere und verwalte die Daten deines Arbeitsbereichs."
      />

      <SettingsSection label="Verwalten">
        <SettingsRow
          icon={Clock}
          label="Aktivitätsprotokoll"
          description={
            activeLocation?.activity_retention_days
              ? `Änderungen der letzten ${activeLocation.activity_retention_days} Tage`
              : 'Letzte Änderungen und Aktionen'
          }
          onClick={() => navigate('/settings/activity')}
        />
        <SettingsRow
          icon={Trash2}
          label="Papierkorb"
          description={
            activeLocation?.trash_retention_days
              ? `Innerhalb von ${activeLocation.trash_retention_days} Tagen wiederherstellbar — danach endgültig gelöscht`
              : `Gelöschte ${t.Bins} wiederherstellen oder endgültig entfernen`
          }
          onClick={() => navigate('/settings/trash')}
        />
      </SettingsSection>

      <SettingsSection label="Export & Import" dividerAbove>
        <SettingsRow
          icon={Download}
          label="Exportieren"
          description="Backup oder Tabelle dieses Arbeitsbereichs herunterladen"
          onClick={() => {
            setSelectedLocationId(activeLocationId ?? null);
            setExportDialogOpen(true);
          }}
          disabled={!activeLocationId}
        />
        <SettingsRow
          icon={Upload}
          label="Importieren"
          description="Aus einem Backup wiederherstellen oder eine Tabelle laden"
          onClick={() => {
            resetImportState();
            setSelectedLocationId(activeLocationId ?? null);
            setImportDialogOpen(true);
          }}
          disabled={!activeLocationId}
        />
      </SettingsSection>

      <input
        ref={fileInputRef}
        type="file"
        accept={importFormat === 'zip' ? '.zip,application/zip' : importFormat === 'csv' ? '.csv,text/csv' : '.json'}
        className="hidden"
        onChange={(e) => handleImportFileSelected(e.target.files, selectedLocationId)}
      />

      <Dialog
        open={exportDialogOpen}
        onOpenChange={(open) => {
          if (!open && !exporting) setExportDialogOpen(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exportieren</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">
            <LocationPickerSection
              locations={locations}
              value={selectedLocationId}
              onChange={setSelectedLocationId}
            />
            <div className="space-y-2.5">
              <span id="export-format-label" className="settings-subheading">Format</span>
              <div className="flex flex-col gap-2" role="radiogroup" aria-labelledby="export-format-label">
                <SettingsRadioCard
                  name="export-format"
                  value="zip"
                  current={exportFormat}
                  onChange={setExportFormat}
                  title="Backup (ZIP)"
                  description="Kisten mit Fotos, Anhängen und Einstellungen"
                />
                <SettingsRadioCard
                  name="export-format"
                  value="json"
                  current={exportFormat}
                  onChange={setExportFormat}
                  title="Backup (JSON)"
                  description="Kisten mit Fotos, Anhängen und Einstellungen (Import bis 100 MB)"
                />
                <SettingsRadioCard
                  name="export-format"
                  value="csv"
                  current={exportFormat}
                  onChange={setExportFormat}
                  title="Tabelle (CSV)"
                  description="In Excel oder Google Sheets öffnen"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setExportDialogOpen(false)} disabled={exporting}>
              Abbrechen
            </Button>
            <Button onClick={() => handleExport(selectedLocationId)} disabled={exporting}>
              {exporting ? 'Wird exportiert...' : `${selectedLocationName} exportieren`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={importDialogOpen}
        onOpenChange={(open) => {
          if (!open && !importing) {
            setImportDialogOpen(false);
            resetImportState();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Importieren</DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            <LocationPickerSection
              locations={locations}
              value={selectedLocationId}
              onChange={setSelectedLocationId}
            />

            <div className="space-y-2.5">
              <StepLabel step={1} total={3} id="import-format-label">Format</StepLabel>
              <div className="flex flex-col gap-2" role="radiogroup" aria-labelledby="import-format-label">
                <SettingsRadioCard
                  name="import-format"
                  value="zip"
                  current={importFormat}
                  onChange={setImportFormat}
                  title="Backup (ZIP)"
                  description="Alle Daten inklusive Fotos"
                />
                <SettingsRadioCard
                  name="import-format"
                  value="json"
                  current={importFormat}
                  onChange={setImportFormat}
                  title="Backup (JSON)"
                  description="Daten und Einstellungen, inklusive vorhandener Fotos und Anhänge"
                />
                <SettingsRadioCard
                  name="import-format"
                  value="csv"
                  current={importFormat}
                  onChange={setImportFormat}
                  title="Tabelle (CSV)"
                  description={`${t.Bins} und Gegenstände aus einer Tabelle`}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <StepLabel step={2} total={3} id="import-mode-label">Modus</StepLabel>
              <div className="flex flex-col gap-2" role="radiogroup" aria-labelledby="import-mode-label">
                <SettingsRadioCard
                  name="import-mode"
                  value="merge"
                  current={importMode}
                  onChange={setImportMode}
                  title="Zusammenführen"
                  description="Neue Daten hinzufügen, vorhandene überspringen"
                />
                <SettingsRadioCard
                  name="import-mode"
                  value="replace"
                  current={importMode}
                  onChange={setImportMode}
                  title="Ersetzen"
                  description="Sichtbare Kisten ersetzen. Private Kisten anderer Mitglieder bleiben erhalten."
                  destructive
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <StepLabel step={3} total={3}>Datei</StepLabel>
              <Button variant="outline" onClick={handleImportFileClick} disabled={importing}>
                {hasImportFile ? 'Datei ändern' : 'Datei auswählen'}
              </Button>
              {dryRunPreview && (
                <div className="max-h-48 overflow-y-auto space-y-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-input)] p-2 text-[var(--text-sm)]">
                  {dryRunPreview.toCreate.map((b) => (
                    <div
                      key={b.name}
                      className="flex items-center gap-2 rounded-[var(--radius-xs)] px-2 py-1"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-success)]" />
                      <span className="truncate flex-1">{b.name}</span>
                      <span className="tabular-nums text-[var(--text-tertiary)]">{b.itemCount} {b.itemCount === 1 ? 'Gegenstand' : 'Gegenstände'}</span>
                    </div>
                  ))}
                  {dryRunPreview.toSkip.map((b) => (
                    <div
                      key={`skip-${b.name}`}
                      className="flex items-center gap-2 rounded-[var(--radius-xs)] px-2 py-1 opacity-50"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-tertiary)]" />
                      <span className="truncate flex-1">{b.name}</span>
                      <span className="text-[var(--text-tertiary)]">überspringen</span>
                    </div>
                  ))}
                </div>
              )}
              {importSummary && (
                <p className="settings-row-desc">{importSummary}</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setImportDialogOpen(false);
                resetImportState();
              }}
              disabled={importing}
            >
              Abbrechen
            </Button>
            <Button
              variant={importMode === 'replace' ? 'destructive' : 'default'}
              onClick={() => handleConfirmImport(selectedLocationId)}
              disabled={!hasImportFile || importing}
            >
              {importing ? 'Wird importiert...' : importMode === 'replace' ? 'Ersetzen & importieren' : `${selectedLocationName} importieren`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
