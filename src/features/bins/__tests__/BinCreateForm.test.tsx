import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiSuggestions, Area } from '@/types';

const mocks = vi.hoisted(() => ({
  addPhotosFromFiles: vi.fn(),
  handleAnalyze: vi.fn(),
  handleReanalyze: vi.fn(),
  onApplyDirect: null as ((result: AiSuggestions) => void) | null,
  photos: [] as File[],
  aiEnabled: false,
  aiSettings: null as { id: string } | null,
  areas: [] as Area[],
  areasLoading: false,
}));

vi.mock('@/lib/usePermissions', () => ({ usePermissions: () => ({ canManageAreas: true }) }));

vi.mock('../usePhotoAnalysis', () => ({
  usePhotoAnalysis: (options: { onApplyDirect?: (result: AiSuggestions) => void }) => {
    mocks.onApplyDirect = options.onApplyDirect ?? null;
    return {
      fileInputRef: { current: null },
      photos: mocks.photos,
      photoPreviews: [] as string[],
      analyzing: false,
      analyzeError: null,
      analyzeMode: 'idle' as const,
      analyzePartialText: '',
      cancelAnalyze: vi.fn(),
      handlePhotoSelect: vi.fn(),
      handleRemovePhoto: vi.fn(),
      addPhotosFromFiles: mocks.addPhotosFromFiles,
      handleAnalyze: mocks.handleAnalyze,
      handleReanalyze: mocks.handleReanalyze,
    };
  },
}));

vi.mock('@/lib/reducedMotion', () => ({
  prefersReducedMotion: () => true,
}));

vi.mock('@/features/ai/useAiSettings', () => ({
  useAiSettings: () => ({ settings: mocks.aiSettings, isLoading: false }),
}));

vi.mock('@/features/ai/useAiProviderSetup', () => ({
  useAiProviderSetup: () => ({ configured: false }),
}));

vi.mock('@/lib/aiToggle', () => ({
  useAiEnabled: () => ({ aiEnabled: mocks.aiEnabled }),
}));

vi.mock('@/features/areas/useAreas', () => ({
  useAreaList: () => ({ areas: mocks.areas, isLoading: mocks.areasLoading }),
  buildAreaTree: () => [],
  flattenAreaTree: () => [],
  getAreaPath: () => '',
  notifyAreasChanged: () => {},
}));

vi.mock('../useCustomFields', () => ({
  useCustomFields: () => ({ fields: [] }),
}));

vi.mock('../useQuickAdd', () => ({
  useQuickAdd: () => ({
    value: '',
    setValue: vi.fn(),
    saving: false,
    state: 'input',
    expandedText: '',
    setExpandedText: vi.fn(),
    checked: new Map(),
    structuredItems: null,
    isStructuring: false,
    structureError: null,
    selectedCount: 0,
    handleAdd: vi.fn(),
    handlePaste: vi.fn(),
    handleAiClick: vi.fn(),
    handleExpandedKeyDown: vi.fn(),
    handleExtractClick: vi.fn(),
    toggleChecked: vi.fn(),
    handleConfirmAdd: vi.fn(),
    backToExpanded: vi.fn(),
    cancelExpanded: vi.fn(),
  }),
}));

vi.mock('@/lib/useDictation', () => ({
  useDictation: () => ({
    state: 'idle',
    transcript: '',
    error: null,
    duration: 0,
    structuredItems: null,
    start: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
    confirm: vi.fn(),
    editTranscript: vi.fn(),
    submitEditedTranscript: vi.fn(),
  }),
}));

vi.mock('@/lib/audioRecorder', () => ({
  isRecordingSupported: () => false,
}));

vi.mock('@/features/bins/PhotoBulkAdd', () => ({
  PhotoBulkAdd: () => <div data-testid="photo-bulk-add">wizard</div>,
}));

vi.mock('@/lib/usePlan', () => ({
  usePlan: () => ({
    planInfo: {
      plan: 'pro', status: 'active', activeUntil: null, previousSubStatus: null,
      selfHosted: true, locked: false, features: {},
      upgradeUrl: null, upgradePlusUrl: null, upgradeProUrl: null, portalUrl: null, subscribePlanUrl: null,
      upgradeAction: null, upgradePlusAction: null, upgradeProAction: null, subscribePlanAction: null, portalAction: null,
      canDowngradeToFree: false, aiCredits: null, cancelAtPeriodEnd: null, billingPeriod: null, trialPeriodDays: 7,
    },
    isLoading: false,
    isPro: false, isPlus: false, isFree: false, isSelfHosted: true, isLocked: false,
    isGated: () => false,
    refresh: vi.fn(), usage: null, overLimits: null, isOverAnyLimit: false,
    isLocationOverLimit: () => false, refreshUsage: vi.fn(),
  }),
}));

vi.mock('@/lib/terminology', () => ({
  useTerminology: () => ({
    bin: 'Kiste', bins: 'Kisten', Bin: 'Kiste', Bins: 'Kisten',
    location: 'Standort', locations: 'Standorte', Location: 'Standort', Locations: 'Standorte',
    area: 'Bereich', areas: 'Bereiche', Area: 'Bereich', Areas: 'Bereiche',
  }),
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: null,
    token: null,
    activeLocationId: 'loc-1',
    demoMode: false,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    setActiveLocationId: vi.fn(),
    updateUser: vi.fn(),
    deleteAccount: vi.fn(),
    recoverAccount: vi.fn(),
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// If additional mocks are required due to import graph (e.g., InlineAiSetup pulls more),
// add them here — minimum surface only. The goal is to render the form's mount effect.

import { BinCreateForm } from '../BinCreateForm';

function renderForm(props: Partial<React.ComponentProps<typeof BinCreateForm>> = {}) {
  const onSubmit = vi.fn();
  const defaults: React.ComponentProps<typeof BinCreateForm> = {
    mode: 'full',
    locationId: 'loc-1',
    onSubmit,
    ...props,
  };
  const rendered = render(
    <MemoryRouter>
      <BinCreateForm {...defaults} />
    </MemoryRouter>,
  );
  return { ...rendered, onSubmit };
}

beforeEach(() => {
  mocks.addPhotosFromFiles.mockClear();
  mocks.handleAnalyze.mockClear();
  mocks.handleReanalyze.mockClear();
  mocks.onApplyDirect = null;
  mocks.photos = [];
  mocks.aiEnabled = false;
  mocks.aiSettings = null;
  mocks.areas = [];
  mocks.areasLoading = false;
});

describe('BinCreateForm initialPhotos seeding', () => {
  it('seeds photos once when mounted with initialPhotos', () => {
    const files = [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ];
    const onInitialPhotosConsumed = vi.fn();

    renderForm({ initialPhotos: files, onInitialPhotosConsumed });

    expect(mocks.addPhotosFromFiles).toHaveBeenCalledTimes(1);
    expect(mocks.addPhotosFromFiles).toHaveBeenCalledWith(files);
    expect(onInitialPhotosConsumed).toHaveBeenCalledTimes(1);
  });

  it('does not re-seed when re-rendered with a fresh onInitialPhotosConsumed reference', () => {
    // A new inline callback reference each render changes the effect's dep array
    // and would re-fire without the ref guard. This test exercises that guard.
    const files = [new File(['a'], 'a.jpg', { type: 'image/jpeg' })];
    const consumed1 = vi.fn();
    const { rerender } = renderForm({ initialPhotos: files, onInitialPhotosConsumed: consumed1 });

    const consumed2 = vi.fn();
    act(() => {
      rerender(
        <MemoryRouter>
          <BinCreateForm
            mode="full"
            locationId="loc-1"
            onSubmit={vi.fn()}
            initialPhotos={files}
            onInitialPhotosConsumed={consumed2}
          />
        </MemoryRouter>,
      );
    });

    expect(mocks.addPhotosFromFiles).toHaveBeenCalledTimes(1);
    expect(consumed1).toHaveBeenCalledTimes(1);
    expect(consumed2).not.toHaveBeenCalled();
  });

  it('does nothing when initialPhotos is null', () => {
    const onInitialPhotosConsumed = vi.fn();
    renderForm({ initialPhotos: null, onInitialPhotosConsumed });
    expect(mocks.addPhotosFromFiles).not.toHaveBeenCalled();
    expect(onInitialPhotosConsumed).not.toHaveBeenCalled();
  });

  it('does nothing when initialPhotos is an empty array', () => {
    const onInitialPhotosConsumed = vi.fn();
    renderForm({ initialPhotos: [], onInitialPhotosConsumed });
    expect(mocks.addPhotosFromFiles).not.toHaveBeenCalled();
    expect(onInitialPhotosConsumed).not.toHaveBeenCalled();
  });
});

describe('BinCreateForm wizard mode', () => {
  it('renders single-bin form when initialGroups is null', () => {
    const { getByLabelText, queryByTestId } = renderForm({ initialGroups: null, initialPhotos: null });
    expect(getByLabelText(/name/i)).toBeInTheDocument();
    expect(queryByTestId('photo-bulk-add')).not.toBeInTheDocument();
  });

  it('renders single-bin form when all photos belong to one group', () => {
    const files = [new File(['a'], 'a.jpg', { type: 'image/jpeg' })];
    const { getByLabelText, queryByTestId } = renderForm({ initialPhotos: files, initialGroups: [0] });
    expect(getByLabelText(/name/i)).toBeInTheDocument();
    expect(queryByTestId('photo-bulk-add')).not.toBeInTheDocument();
  });

  it('renders PhotoBulkAdd when initialGroups has more than one distinct id', () => {
    const files = [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ];
    const { queryByLabelText, getByTestId } = renderForm({ initialPhotos: files, initialGroups: [0, 1] });
    expect(queryByLabelText(/name/i)).not.toBeInTheDocument();
    expect(getByTestId('photo-bulk-add')).toBeInTheDocument();
  });

  it('switches to wizard mode when 2 files are selected via file input', async () => {
    const { container } = renderForm();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const files = [
      new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
      new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
    ];
    Object.defineProperty(input, 'files', { value: files });
    fireEvent.change(input);
    await waitFor(() => expect(screen.getByTestId('photo-bulk-add')).toBeInTheDocument());
  });
});

describe('BinCreateForm full mode AI populate', () => {
  function enableAiWithPhoto() {
    mocks.aiEnabled = true;
    mocks.aiSettings = { id: 's1' };
    mocks.photos = [new File(['img'], 'bin.jpg', { type: 'image/jpeg' })];
  }

  it('queues the description and keeps a custom title only on explicit background save', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'My title' } });
    fireEvent.change(screen.getByLabelText(/Gegenstände oder Notizen/i), { target: { value: 'Adapter underneath' } });
    fireEvent.click(screen.getByRole('button', { name: /Speichern & im Hintergrund analysieren/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      name: 'My title', notes: 'Adapter underneath',
      background: expect.objectContaining({ rename: false, userText: 'Adapter underneath' }),
    }));
    expect(mocks.handleAnalyze).not.toHaveBeenCalled();
  });

  it('saves a named photo snapshot with the description as notes without running AI', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    const name = screen.getByLabelText(/^name/i).getAttribute('placeholder');
    expect(name).toMatch(/^Kiste · /);
    fireEvent.change(screen.getByLabelText(/Gegenstände oder Notizen/i), { target: { value: 'Router underneath' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mit Notiz speichern' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      name, notes: 'Router underneath', items: [], photos: mocks.photos,
    }));
    expect(onSubmit.mock.calls[0][0].background).toBeUndefined();
    expect(mocks.handleAnalyze).not.toHaveBeenCalled();
  });

  it('renders the plain text fallback when recording is unavailable', () => {
    enableAiWithPhoto();
    const { container } = renderForm();

    const textbox = screen.getByLabelText(/Gegenstände oder Notizen/i);
    expect(textbox.tagName).toBe('TEXTAREA');
    expect(textbox).toHaveAttribute('rows', '3');
    expect(textbox).toHaveAttribute('maxlength', '5000');

    expect(screen.getByRole('button', { name: /Mit KI ausfüllen/i })).toBeEnabled();
    expect(container.querySelector('[data-tour="quick-add"]')).toBeNull();
    expect(screen.queryByPlaceholderText(/Gegenstände hinzufügen/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Mit KI hinzufügen/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/diktieren/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Gegenstand hinzufügen/i)).not.toBeInTheDocument();
  });

  it('keeps Populate using AI disabled until a photo is added', () => {
    mocks.aiEnabled = true;
    mocks.aiSettings = { id: 's1' };
    mocks.photos = [];
    renderForm();

    expect(screen.getByRole('button', { name: /Mit KI ausfüllen/i })).toBeDisabled();
  });

  it('sends typed text and current items to AI without converting the text into items', () => {
    enableAiWithPhoto();
    renderForm();

    const textbox = screen.getByLabelText(/Gegenstände oder Notizen/i) as HTMLTextAreaElement;
    fireEvent.change(textbox, { target: { value: '  two hammers and a roll of tape  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));

    expect(mocks.handleAnalyze).toHaveBeenCalledTimes(1);
    expect(mocks.handleAnalyze).toHaveBeenCalledWith({
      userText: '  two hammers and a roll of tape  ',
      currentItems: [],
    });
    // Text stays in the field (it is not auto-converted into item rows).
    expect(textbox.value).toBe('  two hammers and a roll of tape  ');
    expect(screen.getByText('0 Gegenstände')).toBeInTheDocument();
  });

  it('does not show the misleading add-one-below empty hint in full mode', () => {
    renderForm();
    expect(screen.queryByText(/füge unten einen hinzu/i)).not.toBeInTheDocument();
    expect(screen.getByText('Noch keine Gegenstände')).toBeInTheDocument();
  });

  it('shows helper text describing when the typed AI text is sent', () => {
    enableAiWithPhoto();
    renderForm();
    expect(screen.getByText(/Die KI erhält Fotos und Beschreibung.*Speicherbestätigung/i)).toBeInTheDocument();
  });

  it('lets users recover unapplied text without a photo or AI and preserves quantities and notes', () => {
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    const text = screen.getByLabelText(/Gegenstände oder Notizen/i);
    fireEvent.change(text, { target: { value: '2x Hammers\n\n Tape ' } });

    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));

    expect(onSubmit).not.toHaveBeenCalled();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/verschiebe ihn in die Notizen/i);
    expect(text).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: '2 Gegenstände hinzufügen' }));
    expect(text).toHaveValue('');
    for (const note of ['Top shelf', 'Handle with care']) {
      fireEvent.change(text, { target: { value: note } });
      fireEvent.click(screen.getByRole('button', { name: 'Zu Notizen verschieben' }));
    }
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ name: 'Hammers', quantity: 2 }, 'Tape'],
      notes: 'Top shelf\nHandle with care',
    }));
    expect(mocks.handleAnalyze).not.toHaveBeenCalled();
  });

  it('allows Create after typed text is applied by a successful Populate using AI', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    fireEvent.change(screen.getByLabelText(/Gegenstände oder Notizen/i), { target: { value: 'two hammers' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));

    const result: AiSuggestions = { name: 'Garage Tools', items: [{ name: 'Hammer', quantity: 2 }] };
    act(() => mocks.onApplyDirect?.(result));

    expect((screen.getByLabelText(/^name/i) as HTMLInputElement).value).toBe('Garage Tools');
    expect(screen.getByDisplayValue('Hammer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].name).toBe('Garage Tools');
  });

  it('blocks Create again after editing applied text until re-populated or cleared', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    const textbox = screen.getByLabelText(/Gegenstände oder Notizen/i);
    fireEvent.change(textbox, { target: { value: 'two hammers' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] }));

    // Edit the text after a successful populate: must populate again or clear.
    fireEvent.change(textbox, { target: { value: 'three hammers' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/Tippe auf „Mit KI ausfüllen“, um deinen Text anzuwenden/i);

    // Error resets on edit; re-populating applies the new text and unblocks submit.
    fireEvent.change(textbox, { target: { value: 'four hammers' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer', quantity: 4 }] }));
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    // Clearing applied text after an edit also allows Create.
    fireEvent.change(textbox, { target: { value: 'some unsent note' } });
    fireEvent.change(textbox, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('allows Create when editing name/items manually after a successful populate', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    fireEvent.change(screen.getByLabelText(/Gegenstände oder Notizen/i), { target: { value: 'two hammers' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] }));

    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Workshop Tools' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].name).toBe('Workshop Tools');
  });

  it('forwards latest edited text and current items to handleReanalyze', async () => {
    enableAiWithPhoto();
    renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    const textbox = screen.getByLabelText(/Gegenstände oder Notizen/i);
    fireEvent.change(textbox, { target: { value: 'two hammers' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] }));

    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Workshop' } });
    fireEvent.change(textbox, { target: { value: 'three hammers plus a screwdriver' } });
    const itemInput = screen.getByLabelText('Gegenstandsname');
    fireEvent.change(itemInput, { target: { value: 'Sledgehammer' } });
    fireEvent.blur(itemInput);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    fireEvent.click(screen.getByRole('button', { name: /Fotos und Text mit KI neu analysieren/i }));

    expect(mocks.handleReanalyze).toHaveBeenCalledTimes(1);
    expect(mocks.handleReanalyze).toHaveBeenCalledWith(
      { name: 'Workshop', items: [{ name: 'Sledgehammer', quantity: 2 }] },
      {
        userText: 'three hammers plus a screwdriver',
        currentItems: [{ name: 'Sledgehammer', quantity: 2 }],
      },
    );
  });

  it('marks reanalyzed text as applied so Create is allowed after reanalyze', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    const textbox = screen.getByLabelText(/Gegenstände oder Notizen/i);
    fireEvent.change(textbox, { target: { value: 'two hammers' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }] }));

    fireEvent.change(textbox, { target: { value: 'two hammers and nails' } });
    fireEvent.click(screen.getByRole('button', { name: /Fotos und Text mit KI neu analysieren/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer', quantity: 2 }, { name: 'Nails', quantity: 1 }] }));

    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('saves edits during the delete undo window without resurrecting or losing items', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'Tools', items: [{ name: 'Hammer' }, { name: 'Tape' }] }));
    fireEvent.click(screen.getAllByLabelText('Gegenstandsaktionen')[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Löschen/i }));
    fireEvent.change(screen.getByLabelText(/Gegenstände oder Notizen/i), { target: { value: 'Nails' } });
    fireEvent.click(screen.getByRole('button', { name: '1 Gegenstand hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ items: ['Tape', 'Nails'] }));
  });

  it('restores previous name and items when undoing AI fields', () => {
    enableAiWithPhoto();
    const { onSubmit } = renderForm();
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Old Name' } });
    fireEvent.change(screen.getByLabelText(/Gegenstände oder Notizen/i), { target: { value: 'one hammer' } });
    fireEvent.click(screen.getByRole('button', { name: /Mit KI ausfüllen/i }));
    act(() => mocks.onApplyDirect?.({ name: 'New Name', items: [{ name: 'Hammer', quantity: 3 }] }));

    expect((screen.getByLabelText(/^name/i) as HTMLInputElement).value).toBe('New Name');
    expect(screen.getByDisplayValue('Hammer')).toBeInTheDocument();

    const undoButtons = screen.getAllByRole('button', { name: /KI-Vorschlag rückgängig machen/i });
    fireEvent.click(undoButtons[0]);
    expect((screen.getByLabelText(/^name/i) as HTMLInputElement).value).toBe('Old Name');
    fireEvent.click(screen.getAllByRole('button', { name: /KI-Vorschlag rückgängig machen/i })[0]);
    expect(screen.queryByDisplayValue('Hammer')).not.toBeInTheDocument();
    expect(screen.getByText('0 Gegenstände')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Notiz speichern' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Old Name', notes: 'one hammer', items: [] }));
  });
});


function makeArea(id: string): Area {
  return {
    id,
    location_id: 'loc-1',
    name: id,
    parent_id: null,
    bin_count: 0,
    descendant_bin_count: 0,
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

describe('BinCreateForm handed-off capture area', () => {
  it('submits the area handed off from QuickCapture', () => {
    mocks.areas = [makeArea('area-1')];
    const { onSubmit } = renderForm({ captureAreaId: 'area-1' });
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ areaId: 'area-1' }));
  });

  it('drops a handed-off area id when the loaded list is empty', () => {
    mocks.areas = [];
    const { onSubmit } = renderForm({ captureAreaId: 'foreign-area' });
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ areaId: null }));
  });

  it('keeps the handed-off area while the initial list is still loading', () => {
    mocks.areas = [];
    mocks.areasLoading = true;
    const { onSubmit, rerender } = renderForm({ captureAreaId: 'area-1' });
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Tools' } });
    expect(screen.getByRole('button', { name: /^Erstellen$/i })).toBeDisabled();

    mocks.areas = [makeArea('area-1')];
    mocks.areasLoading = false;
    rerender(
      <MemoryRouter>
        <BinCreateForm mode="full" locationId="loc-1" onSubmit={onSubmit} captureAreaId="area-1" />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Erstellen$/i }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ areaId: 'area-1' }));
  });
});
