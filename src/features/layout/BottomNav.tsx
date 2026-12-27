import { Camera, House, Menu, ScanLine, Search } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useSlidingIndicator } from '@/lib/useSlidingIndicator';
import { cn } from '@/lib/utils';

interface BottomNavProps {
  canCapture: boolean;
  onNavigate: (path: string) => void;
  onScanClick: () => void;
  onMoreClick: () => void;
}

export function BottomNav({ canCapture, onNavigate, onScanClick, onMoreClick }: BottomNavProps) {
  const { pathname, search, state } = useLocation();
  const current = pathname.startsWith('/bin/') ? state?.backPath?.split('?')[0] ?? '/' : pathname;
  const searching = current === '/bins' || (current === '/' && new URLSearchParams(search).has('q'));
  const CameraIcon = canCapture ? Camera : ScanLine;
  function focusSearch() {
    const input = document.querySelector<HTMLInputElement>('[data-shortcut-search]');
    if ((pathname === '/' || pathname === '/bins') && input) {
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: 'center' });
      return;
    }
    onNavigate(`/bins?focus=search${pathname === '/bins' && search ? `&${search.slice(1)}` : ''}`);
  }

  const items = [
    { id: 'home', label: 'Zuhause', icon: House, action: () => onNavigate('/'), active: current === '/' && !searching },
    { id: 'search', label: 'Suchen', icon: Search, action: focusSearch, active: searching },
    { id: 'more', label: 'Mehr', icon: Menu, action: () => onMoreClick(), active: false },
  ];

  const activeId = items.find((i) => i.active)?.id ?? null;
  const { containerRef, setButtonRef, indicator, animate } = useSlidingIndicator(activeId);

  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-base)] lg:hidden print-hide"
      style={{ paddingBottom: 'var(--safe-bottom)' }}
    >
      <div
        ref={containerRef}
        className="relative mx-3 mb-1 flex items-center justify-around px-1.5 rounded-[var(--radius-xl)] border border-[var(--bottom-bar-border)]"
        style={{
          height: 'var(--bottom-bar-height)',
          background: 'var(--bottom-bar-bg)',
        }}
      >
        {/* Sliding active indicator */}
        {indicator && (
          <div
            aria-hidden
            className="absolute top-1.5 bottom-1.5 rounded-[var(--radius-lg)] motion-reduce:!transition-none"
            style={{
              left: indicator.left,
              width: indicator.width,
              background: 'var(--tab-pill-bg)',
              transition: animate ? 'left 200ms ease-out, width 200ms ease-out' : 'none',
            }}
          />
        )}
        {items.map(({ id, label, icon: Icon, action, active }) => (
          <button
            key={id}
            ref={setButtonRef(id)}
            type="button"
            onClick={action}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative z-10 flex min-w-0 flex-col items-center justify-center gap-[1px] flex-1 h-full',
              active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]',
            )}
          >
            <Icon
              className="h-[22px] w-[22px] transition-colors duration-200 motion-reduce:transition-none"
              strokeWidth={active ? 2.2 : 1.8}
            />
            <span className="max-w-full truncate text-[10px] font-medium leading-tight transition-colors duration-200 motion-reduce:transition-none">
              {label}
            </span>
          </button>
        ))}
        <button
          type="button"
          data-tour="mobile-camera"
          aria-label={canCapture ? 'Kamera öffnen – Foto aufnehmen oder QR-Code scannen' : 'Scannen'}
          onClick={canCapture ? () => onNavigate('/capture?quick=1') : onScanClick}
          className="mx-1 flex h-12 w-16 shrink-0 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--accent)] text-[var(--text-on-accent)] shadow-sm motion-safe:transition-transform motion-safe:duration-100 motion-safe:active:scale-95"
        >
          <CameraIcon className="size-6" />
        </button>
      </div>
    </nav>
  );
}
