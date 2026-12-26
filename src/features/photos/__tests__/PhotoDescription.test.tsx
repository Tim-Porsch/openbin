import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef, type FormEvent } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecordingHandle } from '@/lib/audioRecorder';

const mocks = vi.hoisted(() => ({
  showToast: vi.fn(),
  startRecording: vi.fn(),
  apiFetch: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ showToast: mocks.showToast, updateToast: vi.fn() }),
}));

vi.mock('@/lib/audioRecorder', () => ({
  startRecording: mocks.startRecording,
}));

vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { apiFetch: mocks.apiFetch, ApiError };
});

vi.mock('@/lib/eventBus', () => ({
  Events: { PLAN: 'plan' },
  notify: mocks.notify,
}));

import { PhotoDescription } from '../PhotoDescription';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeHandle(blob = new Blob([new Uint8Array(1200)], { type: 'audio/webm' })) {
  return {
    stop: vi.fn().mockResolvedValue(blob),
    cancel: vi.fn(),
    stream: {} as MediaStream,
  } satisfies RecordingHandle;
}

const baseProps = {
  value: '',
  onChange: vi.fn(),
  onBusyChange: vi.fn(),
  canRecord: false,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('PhotoDescription', () => {
  it('renders an always-visible labelled textarea with default max length and no auto-focus', () => {
    render(<PhotoDescription {...baseProps} />);

    const textarea = screen.getByRole('textbox', { name: 'Inhalt beschreiben (optional)' });
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveAttribute('maxlength', '5000');
    expect(textarea).toHaveAttribute('rows', '3');
    expect(textarea).not.toHaveFocus();
    expect(screen.queryByRole('button', { name: /aufnehmen/i })).not.toBeInTheDocument();
  });

  it('supports custom label, id, placeholder, maxLength, and inputRef', () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(
      <PhotoDescription
        {...baseProps}
        label="Notes"
        id="photo-notes"
        placeholder="Type notes"
        maxLength={2000}
        inputRef={ref}
      />,
    );

    const textarea = screen.getByRole('textbox', { name: 'Notes' });
    expect(textarea).toHaveAttribute('id', 'photo-notes');
    expect(textarea).toHaveAttribute('placeholder', 'Type notes');
    expect(textarea).toHaveAttribute('maxlength', '2000');
    expect(ref.current).toBe(textarea);
    expect(screen.getByText('0/2000')).toBeInTheDocument();
  });

  it('clamps changes to the configured max length', () => {
    const onChange = vi.fn();
    render(<PhotoDescription {...baseProps} maxLength={10} onChange={onChange} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'abcdefghijklmno' } });

    expect(onChange).toHaveBeenCalledWith('abcdefghij');
  });

  it('notifies busy changes only when busy state changes', () => {
    const onBusyChange = vi.fn();
    mocks.startRecording.mockReturnValue(new Promise(() => {}));
    const { rerender } = render(
      <PhotoDescription {...baseProps} canRecord onBusyChange={onBusyChange} />,
    );
    expect(onBusyChange).toHaveBeenLastCalledWith(false);

    rerender(
      <PhotoDescription
        {...baseProps}
        canRecord
        onBusyChange={(busy) => onBusyChange(busy)}
      />,
    );
    expect(onBusyChange).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
  });

  it('records, appends transcription to existing text, and exposes busy through all states', async () => {
    const permission = deferred<RecordingHandle>();
    const handle = makeHandle();
    mocks.startRecording.mockReturnValue(permission.promise);
    mocks.apiFetch.mockResolvedValue({ text: 'top shelf' });
    const onChange = vi.fn();
    const onBusyChange = vi.fn();

    render(
      <PhotoDescription
        {...baseProps}
        value="Tools in garage."
        onChange={onChange}
        onBusyChange={onBusyChange}
        canRecord
      />,
    );
    const textarea = screen.getByRole('textbox');
    const initialOnBusyCalls = onBusyChange.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    expect(screen.getByText(/Mikrofon wird angefordert/i)).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(onBusyChange).toHaveBeenLastCalledWith(true);

    await act(async () => {
      permission.resolve(handle);
    });

    expect(screen.getByLabelText(/Aufnahme: 0:00/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aufnahme beenden/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aufnahme abbrechen/i })).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Aufnahme beenden/i }));
    expect(screen.getByLabelText(/Audio wird transkribiert/i)).toBeInTheDocument();
    expect(onBusyChange).toHaveBeenLastCalledWith(true);

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('Tools in garage. top shelf');
    });
    await waitFor(() => {
      expect(onBusyChange).toHaveBeenLastCalledWith(false);
    });
    expect(onBusyChange.mock.calls.length).toBeGreaterThan(initialOnBusyCalls);
    expect(screen.getByRole('button', { name: /aufnehmen/i })).toBeInTheDocument();
    expect(textarea).toBeInTheDocument();
  });

  it('uses newlines/whitespace sensibly and respects maxLength when appending', async () => {
    const handle = makeHandle();
    mocks.startRecording.mockResolvedValue(handle);
    mocks.apiFetch.mockResolvedValue({ text: '  extra words  ' });
    const onChange = vi.fn();
    render(
      <PhotoDescription
        {...baseProps}
        value="abcdefgh"
        onChange={onChange}
        canRecord
        maxLength={12}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: /Aufnahme beenden/i }));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('abcdefgh ext');
    });
  });

  it('cancels recording and permission requests', async () => {
    const permission = deferred<RecordingHandle>();
    const handle = makeHandle();
    mocks.startRecording.mockReturnValue(permission.promise);
    const onBusyChange = vi.fn();
    render(<PhotoDescription {...baseProps} canRecord onBusyChange={onBusyChange} />);

    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    fireEvent.click(screen.getByRole('button', { name: /Mikrofonanfrage abbrechen/i }));
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', { name: /aufnehmen/i })).toBeInTheDocument();

    await act(async () => {
      permission.resolve(handle);
    });
    expect(handle.cancel).toHaveBeenCalled();
  });

  it('keeps recording buttons from submitting an enclosing form and allows keyboard fallback', async () => {
    const handle = makeHandle();
    mocks.startRecording.mockResolvedValue(handle);
    const onSubmit = vi.fn((e: FormEvent<HTMLFormElement>) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <PhotoDescription {...baseProps} canRecord />
        <button type="submit">Save</button>
      </form>,
    );

    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: /Aufnahme beenden/i }));
    fireEvent.click(screen.getByRole('button', { name: /Transkription abbrechen/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('cancels active work and clears busy when disabled or unmounted', async () => {
    const handle = makeHandle();
    mocks.startRecording.mockResolvedValue(handle);
    const onBusyChange = vi.fn();
    const { rerender, unmount } = render(
      <PhotoDescription {...baseProps} canRecord onBusyChange={onBusyChange} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(onBusyChange).toHaveBeenLastCalledWith(true);

    rerender(<PhotoDescription {...baseProps} canRecord disabled onBusyChange={onBusyChange} />);
    expect(handle.cancel).toHaveBeenCalled();
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('textbox')).toBeDisabled();

    // Fresh recording then unmount should reset parent busy.
    freezeStart();
    rerender(<PhotoDescription {...baseProps} canRecord onBusyChange={onBusyChange} />);
    fireEvent.click(screen.getByRole('button', { name: /aufnehmen/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(onBusyChange).toHaveBeenLastCalledWith(true);
    unmount();
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });
});

function freezeStart() {
  mocks.startRecording.mockResolvedValue(makeHandle());
}
