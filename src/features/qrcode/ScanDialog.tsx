import { AlertCircle, Lock, Plus, RotateCcw, ScanLine, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BinCreateDialog } from '@/features/bins/BinCreateDialog';
import { lookupBinByCodeSafe } from '@/features/bins/useBins';
import { recordScan } from '@/features/dashboard/scanHistory';
import { recordBinUsage } from '@/features/usage/recordBinUsage';
import { ApiError, apiFetch } from '@/lib/api';
import { compactQrPattern } from '@/lib/constants';
import { BIN_URL_REGEX } from '@/lib/qr';
import { useTerminology } from '@/lib/terminology';
import { haptic } from '@/lib/utils';
import type { Bin } from '@/types';
import { QrScanner } from './QrScanner';

export interface ScanDestinationMode {
  /** Only bins belonging to this location are accepted. */
  locationId: string | null;
  /** Called with a validated, accessible destination bin. Never navigates or submits. */
  onSelect: (bin: Bin) => void;
}

interface ScanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional scoped mode: pick a bin instead of opening it. */
  destination?: ScanDestinationMode;
  /** Render inline inside an existing dialog instead of creating a nested modal. */
  inline?: boolean;
}

export function ScanDialog({ open, onOpenChange, destination, inline }: ScanDialogProps) {
  const t = useTerminology();
  const navigate = useNavigate();
  const [error, setError] = useState<string>('');
  const [scanning, setScanning] = useState(true);
  const [unknownId, setUnknownId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState('');
  const [manualLoading, setManualLoading] = useState(false);
  const lookup = useRef(0);
  const [scanErrorType, setScanErrorType] = useState<'deleted' | 'forbidden' | 'unavailable' | 'wrong-location' | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a location switch invalidates pending destinations
  useEffect(() => {
    if (open) {
      setError('');
      setUnknownId(null);
      setManualCode('');
      setManualError('');
      setManualLoading(false);
      setScanning(true);
      setScanErrorType(null);
    }
    // Discard pending QR and manual lookups on dismissal, unmount or a location switch.
    return () => { lookup.current += 1; };
  }, [open, destination?.locationId]);

  const selectDestinationBin = useCallback(
    (bin: Bin) => {
      if (!destination) return;
      if (!bin.location_id || !destination.locationId || bin.location_id !== destination.locationId) {
        setError('');
        setUnknownId(null);
        setScanErrorType('wrong-location');
        return;
      }
      haptic();
      destination.onSelect(bin);
      onOpenChange(false);
    },
    [destination, onOpenChange],
  );

  async function handleManualLookup() {
    const code = manualCode.trim().toUpperCase();
    if (!code || manualLoading) return;
    const request = ++lookup.current;
    setManualError('');
    setManualLoading(true);
    try {
      const result = await lookupBinByCodeSafe(code);
      if (request !== lookup.current) return;
      if (result.status === 'found' && result.bin) {
        if (destination) {
          selectDestinationBin(result.bin);
          return;
        }
        haptic();
        recordScan(result.bin.id);
        recordBinUsage(result.bin.id, 'manual');
        onOpenChange(false);
        navigate(`/bin/${result.bin.id}`);
        return;
      }
      if (result.status === 'deleted') {
        setScanErrorType('deleted');
        return;
      }
      if (result.status === 'forbidden') {
        setScanErrorType('forbidden');
        return;
      }
      setManualError(`Keine ${t.bin} mit diesem Code gefunden`);
    } catch {
      if (request === lookup.current) setManualError(`Keine ${t.bin} mit diesem Code gefunden`);
    } finally {
      if (request === lookup.current) setManualLoading(false);
    }
  }

  const handleScan = useCallback(
    async (decodedText: string) => {
      const request = ++lookup.current;
      setManualLoading(false);
      const match = decodedText.match(BIN_URL_REGEX);
      const token = decodedText.match(compactQrPattern)?.[1];
      if (match || token) {
        let binId = match?.[1] ?? '';
        if (!destination) haptic();
        setScanning(false);
        try {
          if (token) {
            binId = (await apiFetch<{ id: string }>(`/api/bins/qr/${token}`)).id;
            if (request !== lookup.current) return;
            if (!binId) throw new Error('Ungültiger QR-Link');
          }
          const bin = !token || destination ? await apiFetch<Bin>(`/api/bins/${binId}`) : null;
          if (request !== lookup.current) return;
          if (destination) {
            if (!bin?.id) throw new Error('Ungültiges Ziel');
            selectDestinationBin(bin);
            return;
          }
          recordScan(binId);
          recordBinUsage(binId, 'scan');
          onOpenChange(false);
          navigate(`/bin/${binId}`);
        } catch (err: unknown) {
          if (request !== lookup.current) return;
          const status = err instanceof ApiError ? err.status : undefined;
          if (status === 410) {
            setScanErrorType('deleted');
          } else if (status === 403) {
            setScanErrorType('forbidden');
          } else {
            if (token || (destination && status !== 404)) {
              setScanErrorType('unavailable');
              setError(`Prüfe deine Verbindung und deinen Zugriff auf diese ${t.bin}.`);
            }
            else setUnknownId(binId);
          }
        }
      } else {
        setScanning(false);
        setError(decodedText);
      }
    },
    [destination, navigate, onOpenChange, selectDestinationBin, t.bin],
  );

  function handleRetry() {
    lookup.current += 1;
    setManualLoading(false);
    setError('');
    setUnknownId(null);
    setScanErrorType(null);
    setScanning(true);
  }

  const body = (
    <>
      {inline ? (
        <div className="flex flex-col space-y-1 text-left mb-4">
          <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
            {destination ? `${t.bin} als Ziel scannen` : 'QR-Code scannen'}
          </h3>
          {destination && (
            <p className="text-[13px] text-[var(--text-tertiary)]">
              Richte die Kamera auf den QR-Code einer {t.bin} an diesem Standort.
            </p>
          )}
        </div>
      ) : (
        <DialogHeader>
          <DialogTitle>{destination ? `${t.Bin} als Ziel scannen` : 'QR-Code scannen'}</DialogTitle>
        </DialogHeader>
      )}

      {error ? (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-5 text-center">
              <div className="h-14 w-14 rounded-[var(--radius-xl)] bg-[var(--destructive)] bg-opacity-10 flex items-center justify-center">
                <AlertCircle className="h-7 w-7 text-[var(--destructive)]" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[17px] font-semibold text-[var(--text-primary)]">
                  {scanErrorType === 'unavailable'
                    ? (destination ? 'Dieses Etikett konnte nicht geprüft werden' : 'Dieses Etikett konnte nicht geöffnet werden')
                    : `Kein gültiger ${t.Bin}-QR-Code`}
                </p>
                <p className="text-[13px] text-[var(--text-tertiary)] break-all max-w-xs mx-auto leading-relaxed">{error}</p>
              </div>
              <Button variant="outline" onClick={handleRetry} className="mt-1">
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Erneut scannen
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : scanErrorType === 'deleted' ? (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-5 text-center">
              <div className="h-14 w-14 rounded-[var(--radius-xl)] bg-[var(--destructive)] bg-opacity-10 flex items-center justify-center">
                <Trash2 className="h-7 w-7 text-[var(--destructive)]" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[17px] font-semibold text-[var(--text-primary)]">Diese {t.bin} wurde gelöscht</p>
                <p className="text-[13px] text-[var(--text-tertiary)] leading-relaxed">
                  {destination
                    ? `Wähle eine andere ${t.bin} an diesem Standort.`
                    : 'Sie kann möglicherweise aus dem Papierkorb wiederhergestellt werden.'}
                </p>
              </div>
              <div className="flex gap-2.5 mt-1">
                <Button variant="outline" onClick={handleRetry}>
                  <RotateCcw className="h-4 w-4 mr-1.5" />
                  Erneut scannen
                </Button>
                {!destination && (
                  <Button onClick={() => { onOpenChange(false); navigate('/trash'); }}>
                    <Trash2 className="h-4 w-4 mr-1.5" />
                    Papierkorb öffnen
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : scanErrorType === 'forbidden' ? (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-5 text-center">
              <div className="h-14 w-14 rounded-[var(--radius-xl)] bg-[var(--accent)] bg-opacity-10 flex items-center justify-center">
                <Lock className="h-7 w-7 text-[var(--accent)]" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[17px] font-semibold text-[var(--text-primary)]">
                  {destination
                    ? `Du hast keinen Zugriff auf diese ${t.bin}`
                    : `Diese ${t.bin} gehört zu einem anderen Standort`}
                </p>
                <p className="text-[13px] text-[var(--text-tertiary)] leading-relaxed">
                  {destination
                    ? `Wähle eine ${t.bin} an diesem Standort, auf die du Zugriff hast.`
                    : `Du musst dem Standort beitreten, zu dem diese ${t.bin} gehört, um sie zu sehen.`}
                </p>
              </div>
              <Button variant="outline" onClick={handleRetry} className="mt-1">
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Erneut scannen
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : scanErrorType === 'wrong-location' ? (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-5 text-center">
              <div className="h-14 w-14 rounded-[var(--radius-xl)] bg-[var(--accent)] bg-opacity-10 flex items-center justify-center">
                <Lock className="h-7 w-7 text-[var(--accent)]" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[17px] font-semibold text-[var(--text-primary)]">
                  Diese {t.bin} ist an einem anderen Standort
                </p>
                <p className="text-[13px] text-[var(--text-tertiary)] leading-relaxed">
                  Wähle eine {t.bin} am selben Standort.
                </p>
              </div>
              <Button variant="outline" onClick={handleRetry} className="mt-1">
                <RotateCcw className="h-4 w-4 mr-1.5" />
                Erneut scannen
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : unknownId ? (
        <Card>
          <CardContent className="py-8">
            <div className="flex flex-col items-center gap-5 text-center">
              <div className="h-14 w-14 rounded-[var(--radius-xl)] bg-[var(--accent)] bg-opacity-10 flex items-center justify-center">
                <ScanLine className="h-7 w-7 text-[var(--accent)]" />
              </div>
              <div className="space-y-1.5">
                <p className="text-[17px] font-semibold text-[var(--text-primary)]">{t.Bin} nicht gefunden</p>
                <p className="text-[13px] text-[var(--text-tertiary)] leading-relaxed">
                  {destination
                    ? `Dieser QR-Code passt zu keiner ${t.bin} an diesem Standort.`
                    : `Dieser QR-Code verweist auf eine ${t.bin}, die noch nicht existiert.`}
                </p>
              </div>
              <div className="flex gap-2.5 mt-1">
                <Button variant="outline" onClick={handleRetry}>
                  <RotateCcw className="h-4 w-4 mr-1.5" />
                  Erneut scannen
                </Button>
                {!destination && (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4 mr-1.5" />
                    {t.Bin} erstellen
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="py-5">
            {open && <QrScanner paused={!scanning || manualLoading} onScanSuccess={handleScan} />}
            {scanning && (
              <p className="mt-5 text-center text-[13px] text-[var(--text-tertiary)]">
                Richte die Kamera auf {destination ? `den QR-Code der Ziel-${t.bin}` : `den QR-Code einer ${t.bin}`}
              </p>
            )}
            {!scanning && (
              <div className="flex items-center justify-center py-8 text-[var(--text-tertiary)]">
                {destination ? 'Wird geprüft…' : 'Weiterleitung…'}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Manual lookup by short code */}
      <div className="mt-4">
        <Label className="text-[15px] font-semibold text-[var(--text-primary)] mb-3 block">
          Manuelle Suche
        </Label>
        <div className="flex gap-2">
          <Input
            value={manualCode}
            onChange={(e) => {
              setManualCode(e.target.value.toUpperCase());
              setManualError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleManualLookup();
              }
            }}
            placeholder={`Code der ${t.bin} eingeben`}
            maxLength={6}
            disabled={manualLoading}
            className="flex-1 font-mono uppercase tracking-widest"
          />
          <Button
            onClick={handleManualLookup}
            disabled={!manualCode.trim() || manualLoading}
            className="rounded-[var(--radius-md)] shrink-0"
          >
            <Search className="h-4 w-4 mr-1.5" />
            Suchen
          </Button>
        </div>
        {manualError && (
          <p className="mt-2 text-[13px] text-[var(--destructive)]">{manualError}</p>
        )}
      </div>
    </>
  );

  if (inline) {
    return (
      <>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-flat)] bg-[var(--bg-input)]/40 p-3">
          {body}
        </div>
        {!destination && (
          <BinCreateDialog
            open={createOpen}
            onOpenChange={(o) => {
              setCreateOpen(o);
              if (!o) handleRetry();
            }}
          />
        )}
      </>
    );
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          {body}
        </DialogContent>
      </Dialog>

      {!destination && (
        <BinCreateDialog
          open={createOpen}
          onOpenChange={(o) => {
            setCreateOpen(o);
            if (!o) handleRetry();
          }}
        />
      )}

    </>
  );
}
