import { Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useClickOutside } from '@/lib/useClickOutside';
import { usePopover } from '@/lib/usePopover';
import { cn } from '@/lib/utils';
import type { OpenCodeGoModel } from '@/types';
import { OPENCODE_GO_CONSOLE_URL } from './aiConstants';
import {
  findOpenCodeGoModel,
  formatContextLimit,
  formatOpenCodeGoModelLabel,
  getOpenCodeGoModelBadges,
  getOpenCodeGoModelWarnings,
  matchesOpenCodeGoModelQuery,
  type OpenCodeGoModelBadge,
} from './openCodeGoModels';

export interface OpenCodeGoModelPickerProps {
  value: string;
  onChange: (modelId: string, model?: OpenCodeGoModel) => void;
  models: OpenCodeGoModel[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  compact?: boolean;
  defaultOptionLabel?: string;
}

const badgeToneClasses: Record<OpenCodeGoModelBadge['tone'], string> = {
  accent: 'bg-[var(--accent)]/10 text-[var(--accent)]',
  success: 'bg-[var(--color-success-soft)] text-[var(--color-success)]',
  muted: 'bg-[var(--bg-input)] text-[var(--text-tertiary)]',
  default: 'bg-[var(--bg-input)] text-[var(--text-secondary)]',
};

function Badge({ badge }: { badge: OpenCodeGoModelBadge }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-[var(--radius-xs)] px-1.5 py-0.5 text-[10px] font-medium leading-none whitespace-nowrap',
        badgeToneClasses[badge.tone],
      )}
    >
      {badge.label}
    </span>
  );
}

type PickerOption =
  | { kind: 'default'; key: string }
  | { kind: 'model'; key: string; model: OpenCodeGoModel };

export function OpenCodeGoModelPicker({
  value,
  onChange,
  models,
  isLoading = false,
  error = null,
  onRetry,
  disabled = false,
  id,
  ariaLabel,
  placeholder,
  compact = false,
  defaultOptionLabel,
}: OpenCodeGoModelPickerProps) {
  const { visible, animating, isOpen, open, close } = usePopover();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listboxId = useId();

  const handleClose = useCallback(() => {
    close();
    setSearch('');
    setActiveIndex(0);
  }, [close]);

  const closeAndRestoreFocus = useCallback(() => {
    handleClose();
    if (!disabled) triggerRef.current?.focus();
  }, [handleClose, disabled]);

  useClickOutside(rootRef, handleClose, !isOpen);

  useEffect(() => {
    if (!isOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAndRestoreFocus();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, closeAndRestoreFocus]);

  const selectedModel = findOpenCodeGoModel(models, value);
  const loadingFirstTime = isLoading && models.length === 0;
  const errorWithoutModels = !!error && models.length === 0;
  const showDefaultValue = value === '' && !!defaultOptionLabel;

  const triggerLabel = loadingFirstTime
    ? 'Modelle werden geladen…'
    : showDefaultValue
      ? defaultOptionLabel
      : selectedModel
        ? formatOpenCodeGoModelLabel(selectedModel)
        : value || placeholder || 'Modell auswählen';

  const query = search.trim().toLowerCase();
  const filtered = models.filter((model) => matchesOpenCodeGoModelQuery(model, query));
  const showDefaultOption =
    !!defaultOptionLabel && (!query || defaultOptionLabel.toLowerCase().includes(query));
  const hasOptions = showDefaultOption || filtered.length > 0;
  const options: PickerOption[] = [
    ...(showDefaultOption && defaultOptionLabel
      ? [{ kind: 'default' as const, key: '__default__' }]
      : []),
    ...filtered.map((model) => ({ kind: 'model' as const, key: model.id, model })),
  ];
  const listboxRendered = visible && !loadingFirstTime && !errorWithoutModels;
  const clampedActiveIndex =
    options.length === 0 ? -1 : Math.min(Math.max(activeIndex, 0), options.length - 1);
  const activeOptionId =
    clampedActiveIndex >= 0 ? `${listboxId}-option-${clampedActiveIndex}` : undefined;

  useEffect(() => {
    if (!isOpen || !listboxRendered) return;
    searchRef.current?.focus();
  }, [isOpen, listboxRendered]);

  function handleTriggerClick() {
    if (disabled) return;
    if (isOpen) {
      handleClose();
      return;
    }
    setSearch('');
    setActiveIndex(0);
    open();
  }

  function selectOption(option: PickerOption) {
    if (option.kind === 'default') {
      onChange('');
    } else {
      onChange(option.model.id, option.model);
    }
    closeAndRestoreFocus();
  }

  function handleSearchKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (options.length === 0) return;
    const current = clampedActiveIndex;

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        setActiveIndex((current + 1) % options.length);
        break;
      }
      case 'ArrowUp': {
        e.preventDefault();
        setActiveIndex((current - 1 + options.length) % options.length);
        break;
      }
      case 'Home': {
        e.preventDefault();
        setActiveIndex(0);
        break;
      }
      case 'End': {
        e.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      }
      case 'Enter': {
        e.preventDefault();
        const option = options[current];
        if (option) selectOption(option);
        break;
      }
    }
  }

  return (
    <div className="relative w-full" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        onClick={handleTriggerClick}
        disabled={disabled}
        className={cn(
          'inline-flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border text-left text-[var(--text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50',
          compact
            ? 'h-8 border-[var(--border-primary)] bg-[var(--bg-elevated)] px-2.5 text-[13px]'
            : 'h-11 border-[var(--border-flat)] bg-[var(--bg-input)] px-3.5 text-base hover:bg-[var(--bg-hover)]',
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxRendered ? listboxId : undefined}
        aria-label={ariaLabel ? `${ariaLabel}: ${triggerLabel}` : undefined}
      >
        <span className={cn('truncate', loadingFirstTime && 'text-[var(--text-tertiary)]')}>
          {triggerLabel}
        </span>
        {loadingFirstTime ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--text-tertiary)]" />
        ) : (
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
        )}
      </button>

      {error && (
        <div
          className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--destructive)]"
          role="alert"
        >
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="font-medium underline underline-offset-2 hover:no-underline"
            >
              Erneut versuchen
            </button>
          )}
        </div>
      )}

      {visible && (
        <div
          className={cn(
            animating === 'exit' ? 'animate-popover-exit' : 'animate-popover-enter',
            'absolute left-0 top-full z-50 mt-1.5 w-full min-w-[260px] max-w-[min(420px,calc(100vw-2rem))] overflow-hidden rounded-[var(--radius-md)] flat-popover',
          )}
        >
          {loadingFirstTime ? (
            <output className="flex items-center gap-2 p-3 text-[12px] text-[var(--text-tertiary)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Modelle werden geladen…
            </output>
          ) : errorWithoutModels ? (
            <div className="p-3 text-[12px] text-[var(--text-tertiary)]">Modelle nicht verfügbar.</div>
          ) : (
            <>
              <div className="border-b border-[var(--border-subtle)] p-2">
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Modelle suchen…"
                  aria-label="Modelle suchen"
                  aria-controls={listboxId}
                  aria-activedescendant={activeOptionId}
                  className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-flat)] bg-[var(--bg-input)] px-2.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
              </div>
              <div
                role="listbox"
                id={listboxId}
                aria-label={ariaLabel ? `${ariaLabel}-Optionen` : 'Modelle'}
                className="max-h-64 overflow-y-auto py-1"
              >
                {options.map((option, index) => {
                  const isActive = index === clampedActiveIndex;
                  const optionId = `${listboxId}-option-${index}`;
                  if (option.kind === 'default') {
                    const isSelected = value === '';
                    return (
                      <button
                        key={option.key}
                        id={optionId}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-active={isActive ? 'true' : undefined}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => selectOption(option)}
                        className={cn(
                          'flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13px] transition-colors',
                          isSelected || isActive
                            ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                        )}
                      >
                        <Check
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isSelected ? 'text-[var(--accent)]' : 'invisible',
                          )}
                        />
                        <span className="truncate">{defaultOptionLabel}</span>
                      </button>
                    );
                  }

                  const model = option.model;
                  const isSelected = value === model.id;
                  const badges = getOpenCodeGoModelBadges(model);
                  return (
                    <button
                      key={option.key}
                      id={optionId}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-active={isActive ? 'true' : undefined}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectOption(option)}
                      className={cn(
                        'flex w-full items-start gap-2 px-2.5 py-2 text-left text-[13px] transition-colors',
                        isSelected || isActive
                          ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                      )}
                    >
                      <Check
                        className={cn(
                          'mt-0.5 h-3.5 w-3.5 shrink-0',
                          isSelected ? 'text-[var(--accent)]' : 'invisible',
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {model.name || model.id}
                          </span>
                          {badges.map((badge) => (
                            <Badge key={badge.label} badge={badge} />
                          ))}
                        </span>
                        {model.name && model.name !== model.id && (
                          <span className="block truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                            {model.id}
                          </span>
                        )}
                        {model.description && (
                          <span
                            className="mt-0.5 block truncate text-[11px] text-[var(--text-tertiary)]"
                            title={model.description}
                          >
                            {model.description}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}

                {!hasOptions && (
                  <p className="px-3 py-3 text-[12px] text-[var(--text-tertiary)]">
                    {query ? 'Keine passenden Modelle' : 'Keine Modelle verfügbar.'}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function OpenCodeGoModelWarnings({
  model,
  compact = false,
}: {
  model?: OpenCodeGoModel;
  compact?: boolean;
}) {
  if (!model) return null;
  const warnings = getOpenCodeGoModelWarnings(model);
  if (warnings.length === 0) return null;
  return (
    <>
      {warnings.map((warning) => (
        <p
          key={warning}
          className={cn('text-[var(--color-warning)]', compact ? 'text-[11px]' : 'text-[11px] leading-relaxed')}
          role="alert"
        >
          {warning}
        </p>
      ))}
    </>
  );
}

export function OpenCodeGoModelInfo({
  model,
  className,
}: {
  model?: OpenCodeGoModel;
  className?: string;
}) {
  if (!model) return null;
  const badges = getOpenCodeGoModelBadges(model);
  return (
    <div className={cn('space-y-1 text-[11px] leading-relaxed text-[var(--text-tertiary)]', className)}>
      {model.description && <p>{model.description}</p>}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {badges.map((badge) => (
          <Badge key={badge.label} badge={badge} />
        ))}
        {model.contextLimit != null && (
          <span>{formatContextLimit(model.contextLimit)} Kontext</span>
        )}
        {model.outputLimit != null && (
          <span>{formatContextLimit(model.outputLimit)} max. Ausgabe</span>
        )}
      </div>
      <OpenCodeGoModelWarnings model={model} />
    </div>
  );
}

export function OpenCodeGoKeyHint({ compact = false }: { compact?: boolean }) {
  return (
    <p className={cn('text-[var(--text-tertiary)]', compact ? 'text-[11px]' : 'text-[12px]')}>
      OpenCode-Go-Abonnementschlüssel – erfordert einen Go- oder Go-Plus-Tarif. Erstelle einen unter API-Schlüssel auf{' '}
      <a
        href={OPENCODE_GO_CONSOLE_URL}
        target="_blank"
        rel="noreferrer"
        className="text-[var(--accent)] hover:underline"
      >
        opencode.ai/console
      </a>
      .
    </p>
  );
}
