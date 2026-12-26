import { LayoutDashboard, Menu, Package, ScanLine, Sparkles } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useSlidingIndicator } from '@/lib/useSlidingIndicator';
import { cn } from '@/lib/utils';

interface BottomNavProps {
  binsLabel?: string;
  onNavigate: (path: string) => void;
  onScanClick: () => void;
  onMoreClick: () => void;
  onAskAi?: () => void;
}

export function BottomNav({ binsLabel = 'Kisten', onNavigate, onScanClick, onMoreClick, onAskAi }: BottomNavProps) {
  const { pathname } = useLocation();

  const items = [
    { id: 'home', label: 'Start', icon: LayoutDashboard, action: () => onNavigate('/'), active: pathname === '/' },
    { id: 'bins', label: binsLabel, icon: Package, action: () => onNavigate('/bins'), active: pathname === '/bins' || pathname.startsWith('/bin/') },
    { id: 'scan', label: 'Scannen', icon: ScanLine, action: () => onScanClick(), active: false },
    ...(onAskAi
      ? [{ id: 'ai', label: 'KI fragen', icon: Sparkles, action: onAskAi, active: false }]
      : []),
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
            className="absolute top-1.5 bottom-1.5 rounded-[var(--radius-lg)]"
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
              active ? 'text-[var(--accent)]' : id === 'ai' ? 'text-[var(--text-tertiary)] dark:text-[var(--ai-accent)]' : 'text-[var(--text-tertiary)]',
            )}
          >
            <Icon
              className="h-[22px] w-[22px] transition-colors duration-200 motion-reduce:transition-none"
              strokeWidth={active ? 2.2 : 1.8}
              {...(id === 'ai' ? { stroke: 'url(#ai-icon-gradient)' } : {})}
            />
            <span className="max-w-full truncate text-[10px] font-medium leading-tight transition-colors duration-200 motion-reduce:transition-none">
              {label}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}
