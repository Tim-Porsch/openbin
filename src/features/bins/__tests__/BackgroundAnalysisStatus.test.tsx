import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api';
import { Events } from '@/lib/eventBus';
import { BackgroundAnalysisStatus } from '../BackgroundAnalysisStatus';
import { notifyBinsChanged } from '../useBins';

vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }));
vi.mock('../useBins', () => ({ notifyBinsChanged: vi.fn() }));

const mockApiFetch = vi.mocked(apiFetch);
const mockNotifyBinsChanged = vi.mocked(notifyBinsChanged);

type Job = {
  binId: string;
  name: string;
  status: 'queued' | 'running' | 'failed' | 'changed' | 'done';
  message: string;
};

function job(overrides: Partial<Job> = {}): Job {
  return {
    binId: 'bin-1',
    name: 'Tools',
    status: 'running',
    message: 'Analyzing photos',
    ...overrides,
  };
}

function renderStatus(props: { locationId?: string; binId?: string } = {}) {
  return render(
    <MemoryRouter>
      <BackgroundAnalysisStatus locationId={props.locationId ?? 'loc-1'} binId={props.binId} />
    </MemoryRouter>,
  );
}

function mockList(jobs: Job[]) {
  mockApiFetch.mockImplementation(async (path, options) => {
    const method = (options?.method ?? 'GET').toUpperCase();
    if (method === 'GET' && String(path).startsWith('/api/ai/background?')) {
      return { results: jobs, count: jobs.length };
    }
    return undefined;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  mockList([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('BackgroundAnalysisStatus', () => {
  it('keeps failed jobs actionable without cluttering the gallery with old successes', async () => {
    mockList([job({ status: 'done' }), job({ binId: 'retry', name: 'Kabel', status: 'failed' })]);
    render(<MemoryRouter><BackgroundAnalysisStatus compact locationId="loc-1" /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: /Kabel wiederholen/ })).toBeVisible();
    expect(screen.queryByText('Tools')).toBeNull();
  });

  it('renders active jobs with dashboard links and allows cancelling', async () => {
    const jobs = [job({ status: 'running', message: 'Reading photos' })];
    mockList(jobs);
    renderStatus();

    const link = await screen.findByRole('link', { name: 'Tools' });
    expect(link).toHaveAttribute('href', '/bin/bin-1');
    expect(screen.getByText('Reading photos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hintergrundanalyse für Tools abbrechen' }));
    await waitFor(() =>
      expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/background/bin-1', { method: 'DELETE' }),
    );
    await waitFor(() => expect(screen.queryByText('Reading photos')).not.toBeInTheDocument());
  });

  it('filters to a single bin on the detail page and does not link to it', async () => {
    mockList([
      job({ binId: 'bin-1', name: 'Tools', status: 'running' }),
      job({ binId: 'bin-2', name: 'Cables', status: 'failed' }),
    ]);
    renderStatus({ binId: 'bin-1' });

    expect(await screen.findByText('Tools')).toBeInTheDocument();
    expect(screen.queryByText('Cables')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hintergrundanalyse für Tools abbrechen' })).toBeInTheDocument();
  });

  it('only offers retry for failed jobs and retries via POST', async () => {
    mockList([
      job({ binId: 'bin-1', name: 'Tools', status: 'failed', message: 'AI unavailable' }),
      job({ binId: 'bin-2', name: 'Cables', status: 'changed', message: 'Edited while analyzing' }),
      job({ binId: 'bin-3', name: 'Boxes', status: 'done', message: 'Finished' }),
    ]);
    renderStatus();

    await screen.findByText('AI unavailable');
    expect(screen.getAllByRole('button', { name: /^Hintergrundanalyse für .* wiederholen/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Hintergrundanalyse für Cables wiederholen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hintergrundanalyse für Boxes wiederholen' })).toBeNull();
    expect(screen.getByText('Edited while analyzing')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hintergrundanalyse für Tools wiederholen' }));
    await waitFor(() =>
      expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/background/bin-1/retry', { method: 'POST' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Hintergrundanalyse für Tools abbrechen' })).toBeInTheDocument(),
    );
  });

  it('dismisses done, changed, and failed jobs via DELETE', async () => {
    mockList([
      job({ binId: 'bin-1', name: 'Tools', status: 'done', message: 'Complete' }),
      job({ binId: 'bin-2', name: 'Cables', status: 'changed', message: 'Kept edits' }),
      job({ binId: 'bin-3', name: 'Boxes', status: 'failed', message: 'Oops' }),
    ]);
    renderStatus();

    await screen.findByText('Complete');
    fireEvent.click(screen.getByRole('button', { name: 'Hintergrundanalyse für Tools ausblenden' }));
    await waitFor(() =>
      expect(mockApiFetch).toHaveBeenCalledWith('/api/ai/background/bin-1', { method: 'DELETE' }),
    );
    await waitFor(() => expect(screen.queryByText('Complete')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Hintergrundanalyse für Cables ausblenden' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hintergrundanalyse für Boxes ausblenden' })).toBeInTheDocument();
  });

  it('shows at most three jobs and reveals the rest on demand', async () => {
    mockList(
      Array.from({ length: 5 }, (_, index) =>
        job({ binId: `bin-${index}`, name: `Bin ${index}`, status: 'done', message: `Done ${index}` }),
      ),
    );
    renderStatus();

    await screen.findByText('Done 0');
    expect(screen.getByText('Done 2')).toBeInTheDocument();
    expect(screen.queryByText('Done 3')).not.toBeInTheDocument();

    const reveal = screen.getByRole('button', { name: /2 weitere anzeigen/i });
    expect(reveal).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(reveal);
    expect(screen.getByText('Done 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Weniger anzeigen/i })).toHaveAttribute('aria-expanded', 'true');
  });

  it('polls while active, pauses while hidden, refreshes on visibility and bin events', async () => {
    vi.useFakeTimers();
    const jobs: Job[] = [job({ status: 'running' })];
    mockList(jobs);
    renderStatus();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText('Tools')).toBeInTheDocument();
    const initialCalls = mockApiFetch.mock.calls.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(mockApiFetch.mock.calls.length).toBe(initialCalls + 1);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(mockApiFetch.mock.calls.length).toBe(initialCalls + 1);

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    const beforeVisible = mockApiFetch.mock.calls.length;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockApiFetch.mock.calls.length).toBe(beforeVisible + 1);

    const beforeBins = mockApiFetch.mock.calls.length;
    await act(async () => {
      window.dispatchEvent(new Event(Events.BINS));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockApiFetch.mock.calls.length).toBe(beforeBins + 1);
  });

  it('notifies bins changed once when an active job finishes and stops polling', async () => {
    vi.useFakeTimers();
    let current: Job[] = [job({ status: 'running' })];
    mockApiFetch.mockImplementation(async () => ({ results: current, count: current.length }));
    renderStatus();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mockNotifyBinsChanged).not.toHaveBeenCalled();

    current = [job({ status: 'done', message: 'Applied suggestions' })];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(mockNotifyBinsChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Applied suggestions')).toBeInTheDocument();

    // Further polls/refreshes must not keep notifying or polling.
    const callsAfterFinish = mockApiFetch.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000);
    });
    expect(mockNotifyBinsChanged).toHaveBeenCalledTimes(1);
    expect(mockApiFetch.mock.calls.length).toBe(callsAfterFinish);
  });

  it('ignores stale responses from a previous location', async () => {
    let resolveOld!: (value: { results: Job[]; count: number }) => void;
    let resolveNew!: (value: { results: Job[]; count: number }) => void;
    const oldPromise = new Promise<{ results: Job[]; count: number }>((resolve) => {
      resolveOld = resolve;
    });
    const newPromise = new Promise<{ results: Job[]; count: number }>((resolve) => {
      resolveNew = resolve;
    });
    mockApiFetch
      .mockReturnValueOnce(oldPromise)
      .mockReturnValueOnce(newPromise);

    const { rerender } = renderStatus({ locationId: 'loc-old' });
    rerender(
      <MemoryRouter>
        <BackgroundAnalysisStatus locationId="loc-new" />
      </MemoryRouter>,
    );

    await act(async () => {
      resolveOld({ results: [job({ name: 'Old secret bin', binId: 'old' })], count: 1 });
      await Promise.resolve();
    });
    expect(screen.queryByText('Old secret bin')).not.toBeInTheDocument();

    await act(async () => {
      resolveNew({ results: [job({ name: 'New bin', binId: 'new' })], count: 1 });
      await Promise.resolve();
    });
    expect(screen.getByText('New bin')).toBeInTheDocument();
  });

  it('handles fetch errors without leaking auth failures and allows retrying', async () => {
    mockApiFetch.mockRejectedValueOnce(Object.assign(new Error('Forbidden secret detail'), { status: 403 }));
    const first = renderStatus();
    await waitFor(() => expect(mockApiFetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/secret detail/i)).not.toBeInTheDocument();
    first.unmount();

    mockApiFetch.mockRejectedValueOnce(new Error('Network down'));
    renderStatus();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Hintergrundanalyse konnte nicht geladen werden/i);
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();

    mockList([job({ status: 'done', message: 'Recovered' })]);
    fireEvent.click(screen.getByRole('button', { name: /Erneut versuchen/i }));
    expect(await screen.findByText('Recovered')).toBeInTheDocument();
  });

  it('shows an action error when cancelling fails', async () => {
    mockApiFetch.mockImplementation(async (_path, options) => {
      const method = (options?.method ?? 'GET').toUpperCase();
      if (method === 'GET') return { results: [job({ status: 'running' })], count: 1 };
      throw new Error('Delete failed');
    });
    renderStatus();

    await screen.findByText('Tools');
    fireEvent.click(screen.getByRole('button', { name: 'Hintergrundanalyse für Tools abbrechen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed');
    // Job remains visible after a failed action.
    expect(screen.getByText('Tools')).toBeInTheDocument();
  });
});
