import { AlertCircle, CheckCircle2, Clock, Info, Loader2, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '@/lib/api';
import { Events, useRefreshOn } from '@/lib/eventBus';
import { cn, focusRing, getErrorMessage } from '@/lib/utils';
import { notifyBinsChanged } from './useBins';

const states = {
  running: { icon: Loader2, label: 'Fotos werden analysiert…' },
  queued: { icon: Clock, label: 'Warte auf KI…' },
  done: { icon: CheckCircle2, label: 'Analyse abgeschlossen' },
  changed: { icon: Info, label: 'Deine Änderungen wurden behalten.' },
  failed: { icon: AlertCircle, label: 'Analyse fehlgeschlagen' },
};

interface Job {
  binId: string;
  name: string;
  status: keyof typeof states;
  message: string;
}

interface Props {
  compact?: boolean;
  locationId: string;
  binId?: string;
}

const active = (job: Job) => job.status === 'running' || job.status === 'queued';

// Translate persisted job messages at the UI boundary, including older jobs.
function jobMessage(job: Job, fallback: string) {
  const added = /^Added (\d+) items?\.$/.exec(job.message);
  if (added) return `${added[1]} ${added[1] === '1' ? 'Gegenstand' : 'Gegenstände'} hinzugefügt.`;
  if (job.message === 'Retrying automatically…') return 'Automatischer neuer Versuch …';
  if (job.message.startsWith('The bin or its photos changed.')) return fallback;
  if (job.message.startsWith('Not enough AI credits.')) return 'Zu wenig KI-Guthaben. Versuche es mit neuem Guthaben erneut.';
  if (job.message.startsWith('Analysis unavailable.')) return 'Analyse nicht verfügbar. Prüfe die KI-Einstellungen und versuche es erneut.';
  if (job.message.startsWith('No usable items recognized.')) return 'Keine Gegenstände erkannt. Prüfe die Fotos oder ergänze den Inhalt von Hand.';
  return job.message || fallback;
}
const unauthorized = (error: unknown) => [401, 403].includes((error as { status?: number })?.status ?? 0);
const action = cn('inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-[var(--radius-sm)] px-2 text-sm hover:bg-[var(--bg-hover)] disabled:opacity-50', focusRing);

export function BackgroundAnalysisStatus(props: Props) {
  // Never reuse a previous location's rows, pending actions or polling state.
  return <JobList key={`${props.locationId}:${props.binId ?? ''}`} {...props} />;
}

function JobList({ locationId, binId, compact }: Props) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const previous = useRef(new Set<string>());
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    if (!recent.length) return;
    const timer = window.setTimeout(() => setRecent([]), 4500);
    return () => window.clearTimeout(timer);
  }, [recent]);
  const generation = useRef(0);
  const version = useRefreshOn(Events.BINS);

  const load = useCallback(async () => {
    const seq = ++generation.current;
    try {
      const { results } = await apiFetch<{ results: Job[] }>(`/api/ai/background?locationId=${encodeURIComponent(locationId)}`);
      if (seq !== generation.current) return;
      const rows = binId ? results.filter(job => job.binId === binId) : results;
      const running = new Set(rows.filter(active).map(job => job.binId));
      const finished = Array.from(previous.current).some(id => !running.has(id));
      if (compact && finished) setRecent(rows.filter(job => previous.current.has(job.binId) && job.status === 'done').map(job => job.binId));
      previous.current = running;
      setJobs(rows);
      setLoadError(false);
      if (finished) notifyBinsChanged();
    } catch (error) {
      if (seq !== generation.current) return;
      if (unauthorized(error)) setJobs([]);
      setLoadError(!unauthorized(error));
    }
  }, [locationId, binId, compact]);

  useEffect(() => {
    void version;
    void load();
    const resume = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', resume);
    return () => {
      generation.current++;
      document.removeEventListener('visibilitychange', resume);
    };
  }, [load, version]);

  const polling = jobs.some(active);
  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    async function poll() {
      if (document.visibilityState === 'visible') await load();
      if (!stopped) timer = window.setTimeout(poll, 4000);
    }
    let timer = window.setTimeout(poll, 4000);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [load, polling]);

  async function update(job: Job, retry = false) {
    if (pending) return;
    setPending(job.binId);
    setActionError('');
    try {
      const path = `/api/ai/background/${encodeURIComponent(job.binId)}`;
      await apiFetch(retry ? `${path}/retry` : path, { method: retry ? 'POST' : 'DELETE' });
      generation.current++;
      if (retry) {
        previous.current.add(job.binId);
        setJobs(rows => rows.map(row => row.binId === job.binId ? { ...row, status: 'queued', message: '' } : row));
      } else {
        previous.current.delete(job.binId);
        setJobs(rows => rows.filter(row => row.binId !== job.binId));
        if (active(job)) notifyBinsChanged();
      }
    } catch (error) {
      const fallback = 'Hintergrundanalyse konnte nicht aktualisiert werden.';
      setActionError(unauthorized(error) ? fallback : getErrorMessage(error, fallback));
    } finally {
      setPending(null);
    }
  }

  const visible = compact ? jobs.filter(job => job.status !== 'done' || recent.includes(job.binId)) : jobs;
  if (!visible.length && !loadError) return null;
  return (
    <section aria-label="Hintergrundanalyse" className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-flat)] px-3 text-[13px]">
      {loadError && (
        <div role="alert" className="row-spread">
          Hintergrundanalyse konnte nicht geladen werden.
          <button type="button" className={action} onClick={load}>Erneut versuchen</button>
        </div>
      )}
      {actionError && <p role="alert" className="py-2 text-[var(--destructive)]">{actionError}</p>}
      {(expanded ? visible : visible.slice(0, 3)).map(job => {
        const { icon: Icon, label } = states[job.status];
        const cancel = active(job);
        return (
          <div key={job.binId} className="flex items-center gap-2">
            <Icon aria-hidden className={cn('size-4 shrink-0', cancel && 'text-[var(--ai-accent)]',
              job.status === 'running' && 'motion-safe:animate-spin', job.status === 'failed' && 'text-[var(--destructive)]')} />
            <div className="min-w-0 flex-1 py-1.5">
              {binId ? <span className="block truncate font-medium">{job.name}</span> : (
                <Link to={`/bin/${encodeURIComponent(job.binId)}`} className={cn('block truncate font-semibold hover:underline', focusRing)}>
                  {job.name}
                </Link>
              )}
              <span className="text-[var(--text-secondary)]">{jobMessage(job, label)}</span>
            </div>
            {job.status === 'failed' && (
              <button type="button" className={action} aria-label={`Hintergrundanalyse für ${job.name} wiederholen`}
                disabled={!!pending} onClick={() => update(job, true)}>
                <RefreshCw className="size-3.5" /> Wiederholen
              </button>
            )}
            <button type="button" className={action} disabled={!!pending} onClick={() => update(job)}
              aria-label={`Hintergrundanalyse für ${job.name} ${cancel ? 'abbrechen' : 'ausblenden'}`}>
              {cancel ? 'Abbrechen' : <X className="size-4" />}
            </button>
          </div>
        );
      })}
      {visible.length > 3 && (
        <button type="button" className={action} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Weniger anzeigen' : `${visible.length - 3} weitere anzeigen`}
        </button>
      )}
    </section>
  );
}
