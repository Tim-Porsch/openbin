import { ScanLine } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { BinPickerList } from '@/components/ui/bin-picker-list';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RadioOption } from '@/components/ui/radio-option';
import { useToast } from '@/components/ui/toast';
import { ScanDialog } from '@/features/qrcode/ScanDialog';
import { useAuth } from '@/lib/auth';
import { useTerminology } from '@/lib/terminology';
import type { Bin } from '@/types';
import { returnItem } from './useCheckouts';

interface ReturnItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemName: string;
  binId: string;
  itemId: string;
  originBinName?: string;
}

export function ReturnItemDialog({ open, onOpenChange, itemName, binId, itemId, originBinName }: ReturnItemDialogProps) {
  const { activeLocationId } = useAuth();
  const t = useTerminology();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'origin' | 'different'>('origin');
  const [targetId, setTargetId] = useState<string | null>(null);
  const [scannedTargetName, setScannedTargetName] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { showToast } = useToast();

  function handleOpenChange(next: boolean) {
    if (!next) {
      setMode('origin');
      setTargetId(null);
      setScannedTargetName(null);
      setScanOpen(false);
      setSearch('');
    }
    onOpenChange(next);
  }

  const handleScannedDestination = useCallback((bin: Bin) => {
    if (bin.id === binId) {
      setMode('origin');
      setTargetId(null);
      setScannedTargetName(null);
    } else {
      setMode('different');
      setTargetId(bin.id);
      setScannedTargetName([bin.name, bin.area_name, bin.short_code].filter(Boolean).join(' · '));
    }
    setScanOpen(false);
  }, [binId]);

  const scanDestination = useMemo(
    () => ({ locationId: activeLocationId, onSelect: handleScannedDestination }),
    [activeLocationId, handleScannedDestination],
  );

  async function handleReturn() {
    setLoading(true);
    try {
      const target = mode === 'different' && targetId ? targetId : undefined;
      await returnItem(binId, itemId, target);
      handleOpenChange(false);
      showToast({ message: `${itemName} zurückgegeben` });
    } catch {
      showToast({ message: 'Zurückgeben fehlgeschlagen' });
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = !scanOpen && (mode === 'origin' || targetId != null);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>&ldquo;{itemName}&rdquo; zurückgeben</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <RadioOption
            selected={mode === 'origin'}
            onClick={() => { setMode('origin'); setTargetId(null); setScannedTargetName(null); setScanOpen(false); }}
            label={`Ursprüngliche ${t.bin}`}
            description={originBinName}
          />
          <RadioOption
            selected={mode === 'different'}
            onClick={() => setMode('different')}
            label={`Andere ${t.bin}`}
          />
        </div>

        {mode === 'different' && (
          <div className="mt-3 animate-fade-in flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScanOpen((v) => !v)}
                aria-expanded={scanOpen}
              >
                <ScanLine className="h-4 w-4 mr-1.5" />
                {scanOpen ? 'Scannen stoppen' : `QR-Code der Ziel-${t.bin} scannen`}
              </Button>
            </div>

            {scanOpen && (
              <ScanDialog
                inline
                open={open}
                onOpenChange={(next) => { if (!next) setScanOpen(false); }}
                destination={scanDestination}
              />
            )}

            {scannedTargetName && (
              <output className="block break-words text-[13px] text-[var(--text-primary)]">
                Gescanntes Ziel: <span className="font-medium">{scannedTargetName}</span>
              </output>
            )}

            <BinPickerList
              excludeBinId={binId}
              selectedBinId={targetId}
              onSelect={(id) => { setTargetId(id); setScannedTargetName(null); setScanOpen(false); }}
              search={search}
              onSearchChange={setSearch}
              paused={!open}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => handleOpenChange(false)}>Abbrechen</Button>
          <Button onClick={handleReturn} disabled={loading || !canSubmit}>
            {loading ? 'Wird zurückgegeben…' : 'Zurückgeben'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
