import { BrandIcon } from '@/components/BrandIcon';
import { Button } from '@/components/ui/button';

export function DemoWelcomeStep({ activeLocationId, onAdvance }: { activeLocationId: string; onAdvance: (id: string) => void }) {
  return (
    <div className="flex flex-col items-center text-center">
      <BrandIcon className="h-16 w-16 text-[var(--accent)] mb-5" />
      <h2 className="text-[22px] font-bold text-[var(--text-primary)] mb-2">
        Willkommen bei OpenBin
      </h2>
      <p className="text-[14px] text-[var(--text-tertiary)] mb-6 leading-relaxed">
        Diese Demo enthält eine fertige Wohnung mit bereits organisierten Kisten. Wir zeigen dir die wichtigsten Funktionen in unter einer Minute.
      </p>
      <Button
        type="button"
        onClick={() => onAdvance(activeLocationId)}
        className="w-full rounded-[var(--radius-md)] h-11 text-[15px]"
      >
        Tour starten
      </Button>
    </div>
  );
}
