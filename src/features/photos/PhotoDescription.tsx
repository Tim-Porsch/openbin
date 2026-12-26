import { Loader2, Mic, Square, X } from 'lucide-react';
import { type Ref, useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useTranscription } from '@/lib/useTranscription';
import { formatElapsed } from '@/lib/utils';

interface PhotoDescriptionProps {
  value: string;
  onChange: (value: string) => void;
  onBusyChange: (busy: boolean) => void;
  canRecord: boolean;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  label?: string;
  inputRef?: Ref<HTMLTextAreaElement>;
  id?: string;
  initialFocus?: boolean;
  describedBy?: string;
  invalid?: boolean;
}

export function PhotoDescription({
  value, onChange, onBusyChange, canRecord, disabled, placeholder, maxLength = 5000,
  label = 'Inhalt beschreiben (optional)', inputRef, id, initialFocus, describedBy, invalid,
}: PhotoDescriptionProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const [shortened, setShortened] = useState(false);
  // useTranscription calls the latest callback, including edits made while waiting for the transcript.
  const { state, duration, error, isRequesting, isBusy, start, stop, cancel } = useTranscription({
    onTranscribed(text) {
      const next = [value.trimEnd(), text.trim()].filter(Boolean).join(' ');
      setShortened(next.length > maxLength);
      onChange(next.slice(0, maxLength));
    },
  });
  const notifyBusy = useRef(onBusyChange);
  notifyBusy.current = onBusyChange;
  useEffect(() => {
    notifyBusy.current(isBusy);
  }, [isBusy]);
  const busy = useRef(isBusy);
  busy.current = isBusy;
  useEffect(() => () => {
    if (busy.current) notifyBusy.current(false);
  }, []);
  useEffect(() => {
    if ((disabled || !canRecord) && isBusy) cancel();
  }, [disabled, canRecord, isBusy, cancel]);

  const recording = state === 'recording';
  const elapsed = formatElapsed(duration);
  const operation = isRequesting ? 'Mikrofonanfrage' : recording ? 'Aufnahme' : 'Transkription';
  return (
    <div className="space-y-1.5">
      <label htmlFor={textareaId} className="block text-[13px] font-medium text-[var(--text-secondary)]">
        {label}
      </label>
      <Textarea
        id={textareaId}
        ref={inputRef}
        data-initial-focus={initialFocus || undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        value={value}
        onChange={(e) => {
          setShortened(false);
          onChange(e.target.value.slice(0, maxLength));
        }}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={3}
        disabled={disabled}
        className="min-h-[68px] px-3 py-2 aria-invalid:border-[var(--destructive)]"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {canRecord && !isBusy && (
          <Button
            type="button" variant="outline" aria-label="Sprachbeschreibung aufnehmen"
            className="gap-2 px-3 text-sm" disabled={disabled || value.length >= maxLength}
            onClick={() => void start()}
          >
            <Mic className="size-4" /> Aufnehmen
          </Button>
        )}
        {isBusy && (
          <>
            {recording ? (
              <>
                <Button type="button" variant="destructive" className="gap-2 px-3 text-sm" onClick={stop} aria-label="Aufnahme beenden">
                  <Square className="size-3 fill-current" /> Beenden
                </Button>
                <output className="text-sm tabular-nums" aria-label={`Aufnahme: ${elapsed}`}>{elapsed}</output>
              </>
            ) : (
              <output className="inline-flex items-center gap-2 text-sm" aria-label={isRequesting ? undefined : 'Audio wird transkribiert'}>
                <Loader2 className="size-4 animate-spin" />
                {isRequesting ? 'Mikrofon wird angefordert…' : 'Wird transkribiert…'}
              </output>
            )}
            <Button type="button" variant="ghost" size="icon" onClick={cancel} aria-label={`${operation} abbrechen`}>
              <X className="size-4" />
            </Button>
          </>
        )}
        <span className="ml-auto text-xs tabular-nums text-[var(--text-tertiary)]">{value.length}/{maxLength}</span>
      </div>
      {(shortened || error) && (
        <p role="alert" className="text-sm text-[var(--destructive)]">
          {error || 'Das Transkript wurde gekürzt, damit es passt. Prüfe den letzten Satz, bevor du fortfährst.'}
        </p>
      )}
    </div>
  );
}
