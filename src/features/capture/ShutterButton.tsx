import { cn } from '@/lib/utils';

interface ShutterButtonProps {
  disabled?: boolean;
  onClick: () => void;
  /** Pulses an accent ring around the shutter when no photos have been taken yet in the relevant scope. */
  showAccentRing: boolean;
  /** Optional `data-tour` attribute hook for the product tour overlay. */
  dataTour?: string;
}

export function ShutterButton({ disabled, onClick, showAccentRing, dataTour }: ShutterButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-tour={dataTour}
      aria-label="Foto aufnehmen"
      className={cn(
        'group relative flex h-24 w-24 shrink-0 touch-manipulation select-none items-center justify-center rounded-full p-0 disabled:opacity-40',
        'focus-visible:outline-none',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative flex h-[68px] w-[68px] items-center justify-center rounded-full border-[3px] border-white transition-transform group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-[var(--accent)] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-black',
        )}
      >
        <span className="h-[54px] w-[54px] rounded-full bg-white" />
        {showAccentRing && (
          <span className="absolute -inset-1 rounded-full ring-[3px] ring-[var(--accent)]" />
        )}
      </span>
    </button>
  );
}
