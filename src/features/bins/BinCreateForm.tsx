import { Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AiConfiguredIndicator, InlineAiSetup } from '@/features/ai/InlineAiSetup';
import { useAiProviderSetup } from '@/features/ai/useAiProviderSetup';
import { useAiSettings } from '@/features/ai/useAiSettings';
import { useAreaList } from '@/features/areas/useAreas';
import { CapturePageBulkGroup } from '@/features/capture/CapturePageBulkGroup';
import { setCapturedReturnTarget } from '@/features/capture/capturedPhotos';
import { PhotoDescription } from '@/features/photos/PhotoDescription';
import { useAiEnabled } from '@/lib/aiToggle';
import { useAuth } from '@/lib/auth';
import { aiItemsToBinItems, binItemsToPayload, parseItemQuantity } from '@/lib/itemQuantities';
import { useTerminology } from '@/lib/terminology';
import { cn, sectionHeader, stickyDialogFooter } from '@/lib/utils';
import type { BinItem, BinVisibility } from '@/types';
import { AiBadge } from './AiBadge';
import { BinAiFillSection } from './BinAiFillSection';
import { BinAiSetupPanel } from './BinAiSetupPanel';
import { BinCreateOnboardingFields } from './BinCreateOnboardingFields';
import { BinMoreOptionsSection } from './BinMoreOptionsSection';
import { type BackgroundRequest, backgroundRequest } from './createBinWithPhotos';
import { ItemList } from './ItemList';
import { PhotoBulkAdd } from './PhotoBulkAdd';
import { PhotoUploadSection } from './PhotoUploadSection';
import { type AiFillField, useAiFillState } from './useAiFillState';
import { useBinCreateWizard } from './useBinCreateWizard';
import { useBinFormFields } from './useBinFormFields';
import { useCustomFields } from './useCustomFields';
import { useDeferredAiFill } from './useDeferredAiFill';
import { useItemEntry } from './useItemEntry';
import { usePhotoAnalysis } from './usePhotoAnalysis';

export interface BinCreateFormData {
  background?: BackgroundRequest;
  name: string;
  items: (string | { name: string; quantity?: number | null })[];
  notes: string;
  tags: string[];
  areaId: string | null;
  icon: string;
  color: string;
  cardStyle: string;
  visibility: BinVisibility;
  customFields: Record<string, string>;
  photos: File[];
}

interface BinCreateFormProps {
  mode: 'full' | 'onboarding';
  locationId: string;
  onSubmit: (data: BinCreateFormData) => void | Promise<void>;
  submitting?: boolean;
  submitLabel?: string;
  showCancel?: boolean;
  standalonePage?: boolean;
  onCancel?: () => void;
  prefillName?: string;
  captureDescription?: string;
  captureAreaId?: string | null;
  allTags?: string[];
  header?: React.ReactNode | ((state: { name: string; color: string; items: BinItem[]; tags: string[]; icon: string; cardStyle: string; areaName: string }) => React.ReactNode);
  className?: string;
  initialPhotos?: File[] | null;
  onInitialPhotosConsumed?: () => void;
  initialGroups?: number[] | null;
  onWizardComplete?: () => void;
  onWizardSaving?: (saving: boolean) => void;
  /** When true, programmatically clicks the photo file input once on mount (gallery deep-link). */
  triggerFilePickerOnMount?: boolean;
}

export function BinCreateForm({
  mode,
  locationId,
  onSubmit,
  submitting,
  submitLabel,
  showCancel,
  standalonePage,
  onCancel,
  prefillName,
  captureDescription,
  captureAreaId,
  allTags,
  header,
  className,
  initialPhotos,
  onInitialPhotosConsumed,
  initialGroups,
  onWizardComplete,
  onWizardSaving,
  triggerFilePickerOnMount,
}: BinCreateFormProps) {
  const t = useTerminology();
  const { areas: areaList, isLoading: areaListLoading } = useAreaList(locationId);
  const areas = areaList ?? [];
  const areasLoading = areaListLoading ?? false;
  const handedOffAreaId = captureAreaId ?? null;
  const { settings: aiSettings, isLoading: aiSettingsLoading } = useAiSettings();
  const { aiEnabled } = useAiEnabled();
  const { demoMode } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();
  const [addingPhotos, setAddingPhotos] = useState(false);

  function handleCameraClick() {
    if (hasDraft) {
      setAddingPhotos(true);
      return;
    }
    setCapturedReturnTarget('bin-create');
    navigate('/capture', { state: { returnTo: location.pathname } });
  }

  const {
    name, setName,
    areaId, setAreaId,
    items, setItems,
    notes, setNotes,
    tags, setTags,
    icon, setIcon,
    color, setColor,
    cardStyle, setCardStyle,
    visibility, setVisibility,
    customFields, setCustomFields,
  } = useBinFormFields({ initialName: prefillName, initialAreaId: handedOffAreaId });

  // Drop a handed-off area id if it no longer belongs to this location once
  // the area list has actually loaded. Newly created picker areas are kept.
  useEffect(() => {
    if (areasLoading) return;
    if (
      handedOffAreaId &&
      areaId === handedOffAreaId &&
      !areas.some((area) => area.id === handedOffAreaId)
    ) {
      setAreaId(null);
    }
  }, [areaId, areas, areasLoading, handedOffAreaId, setAreaId]);

  const { fields: customFieldDefs } = useCustomFields(locationId);

  const aiFill = useAiFillState();

  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  // Plain text passed to AI as items/notes context; kept after AI fills so it can be refined and re-run.
  const [aiInputText, setAiInputText] = useState(captureDescription ?? '');
  const [startedAt] = useState(() => new Date());
  const [voiceBusy, setVoiceBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [textFeedback, setTextFeedback] = useState('');
  const [aiTextError, setAiTextError] = useState<string | null>(null);
  // Text that was sent with the in-flight AI request, and text from the last successful result.
  const pendingAiTextRef = useRef('');
  const appliedAiTextRef = useRef('');
  const aiAnalysisContext = () => ({
    userText: aiInputText,
    currentItems: items.map((i) => ({ name: i.name, quantity: i.quantity })),
  });

  // Onboarding-specific: inline AI setup
  const [aiExpanded, setAiExpanded] = useState(false);
  const setup = useAiProviderSetup({ onSaveSuccess: () => setAiExpanded(false) });
  const aiConfiguredInline = setup.configured || (aiSettings !== null && !aiSettingsLoading);

  // Full-mode: inline AI setup
  const [showAiSetup, setShowAiSetup] = useState(false);
  const fullSetup = useAiProviderSetup({ onSaveSuccess: () => setShowAiSetup(false) });

  const isFull = mode === 'full';
  const aiReady = isFull ? (aiEnabled && !!aiSettings) : aiConfiguredInline;
  const showAi = isFull ? aiEnabled : true;

  const handleAiSetupNeeded = () => {
    if (isFull) {
      setShowAiSetup(true);
    } else {
      setAiExpanded(true);
    }
  };

  const deferredAiFill = useDeferredAiFill({
    onApply: (result) => {
      const filled = new Set<AiFillField>();
      if (result.name) {
        setName(result.name);
        setNameError(null);
        filled.add('name');
      }
      if (result.items?.length) {
        setItems(aiItemsToBinItems(result.items));
        filled.add('items');
      }
      aiFill.markFilled(filled);
    },
  });

  const {
    fileInputRef,
    photos,
    photoPreviews,
    analyzing,
    analyzeError,
    analyzeMode,
    analyzePartialText,
    cancelAnalyze,
    handlePhotoSelect,
    handleRemovePhoto,
    addPhotosFromFiles,
    handleAnalyze,
    handleReanalyze,
  } = usePhotoAnalysis({
    locationId,
    aiConfigured: isFull ? aiReady : aiConfiguredInline,
    onApplyDirect: (result) => {
      appliedAiTextRef.current = result.items?.length ? pendingAiTextRef.current : '';
      setAiTextError(null);
      aiFill.snapshot({ name, items });
      deferredAiFill.schedule(result);
    },
    onAiSetupNeeded: handleAiSetupNeeded,
  });

  const wizard = useBinCreateWizard({
    initialPhotos,
    initialGroups,
  });

  // Clear AI success banner when all photos are removed so the user can re-analyze with new photos.
  useEffect(() => {
    if (photos.length === 0) {
      aiFill.reset();
    }
  }, [photos.length, aiFill.reset]);

  const initialPhotosConsumedRef = useRef(false);
  useEffect(() => {
    if (wizard.wizardActive || initialPhotosConsumedRef.current) return;
    if (!initialPhotos || initialPhotos.length === 0) return;
    initialPhotosConsumedRef.current = true;
    addPhotosFromFiles(initialPhotos);
    onInitialPhotosConsumed?.();
  }, [wizard.wizardActive, initialPhotos, addPhotosFromFiles, onInitialPhotosConsumed]);

  const filePickerTriggeredRef = useRef(false);
  useEffect(() => {
    if (filePickerTriggeredRef.current) return;
    if (!triggerFilePickerOnMount) return;
    filePickerTriggeredRef.current = true;
    fileInputRef.current?.click();
  }, [triggerFilePickerOnMount, fileInputRef]);

  function handleUndoAiField(field: AiFillField) {
    const snap = aiFill.undo(field);
    if (!snap) return;
    if (field === 'name') setName(snap.name);
    else {
      appliedAiTextRef.current = '';
      setItems(snap.items);
    }
  }

  const { quickAdd, dictation, canTranscribe } = useItemEntry({
    binName: name,
    existingItems: items.map((i) => i.name),
    locationId: locationId ?? undefined,
    aiReady,
    aiSettings,
    onAdd: (newItems) => setItems([...items, ...newItems]),
    onNavigateAiSetup: handleAiSetupNeeded,
  });

  const formBusy = analyzing || deferredAiFill.confirmPhase === 'locking' || !!submitting;
  const busy = formBusy || voiceBusy || areasLoading;
  const lines = aiInputText.split('\n').map((line) => line.trim()).filter(Boolean);
  const photoName = isFull && photos.length
    ? `${t.Bin} · ${startedAt.toLocaleString('de-DE', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
    : '';
  const canSavePhoto = !!photoName && !name.trim();
  const pendingText = aiInputText.trim() !== appliedAiTextRef.current ? aiInputText.trim() : '';
  const saveAsNote = !!photoName && !!pendingText && !aiFill.filled.has('items');
  const allowBackground = !!photoName && aiReady && !demoMode && !items.length && !aiFill.filled.size;
  const hasDraft = !!(photos.length || name || items.length || aiInputText || notes || areaId ||
    tags.length || icon || color || cardStyle || visibility === 'private' || Object.keys(customFields).length);

  function applyText(target: 'items' | 'notes') {
    if (busy || !lines.length) return;
    if (target === 'items') {
      const parsed = lines.map(parseItemQuantity);
      if (items.length + parsed.length > 500) {
        setAiTextError(`Eine ${t.bin} kann bis zu 500 Gegenstände enthalten. Füge weniger Zeilen hinzu.`);
        return;
      }
      if (parsed.some((item) => !item.name || item.name.length > 500 || (item.quantity ?? 0) > 999999)) {
        setAiTextError('Prüfe jede Zeile: Name mit bis zu 500 Zeichen und Menge bis 999999.');
        return;
      }
      setItems([...items, ...aiItemsToBinItems(parsed)]);
      // An earlier AI snapshot cannot undo manual additions safely.
      if (aiFill.filled.has('items')) aiFill.undo('items');
      setTextFeedback(`${parsed.length} ${parsed.length === 1 ? 'Gegenstand' : 'Gegenstände'} zur Liste unten hinzugefügt.`);
    } else {
      const updated = [notes.trimEnd(), aiInputText.trim()].filter(Boolean).join('\n');
      if (updated.length > 10000) {
        setAiTextError('Die Notizen zusammen überschreiten 10.000 Zeichen. Kürze den Text zuerst.');
        return;
      }
      setNotes(updated);
      setMoreOptionsOpen(true);
      setTextFeedback('Zu den Notizen unter „Weitere Optionen“ hinzugefügt.');
    }
    appliedAiTextRef.current = '';
    setAiInputText('');
    setAiTextError(null);
    textRef.current?.focus();
  }

  function save(background = false) {
    if (busy) return;
    if (pendingText && !saveAsNote) {
      setAiTextError(aiReady && photos.length
        ? 'Tippe auf „Mit KI ausfüllen“, um deinen Text anzuwenden, ihn als Gegenstände hinzuzufügen oder in die Notizen zu verschieben.'
        : 'Füge deinen Text vor dem Erstellen als Gegenstände hinzu oder verschiebe ihn in die Notizen.');
      textRef.current?.focus();
      return;
    }
    setAiTextError(null);
    const savedName = name.trim() || photoName;
    if (!savedName) return;
    const savedNotes = saveAsNote ? [notes.trim(), pendingText].filter(Boolean).join('\n') : notes.trim();
    if (savedNotes.length > 10000) {
      setAiTextError('Die Notizen zusammen überschreiten 10.000 Zeichen. Kürze den Text zuerst.');
      textRef.current?.focus();
      return;
    }
    const submittableAreaId =
      handedOffAreaId &&
      areaId === handedOffAreaId &&
      !areas.some((area) => area.id === handedOffAreaId)
        ? null
        : areaId;
    onSubmit({
      ...(background && { background: backgroundRequest(!name.trim(), pendingText) }),
      name: savedName,
      items: binItemsToPayload(items),
      notes: savedNotes,
      tags,
      areaId: submittableAreaId,
      icon,
      color,
      cardStyle: cardStyle || '',
      visibility,
      customFields,
      photos,
    });
  }

  if (addingPhotos) {
    return (
      <CapturePageBulkGroup inventory={{
        title: `Neue ${t.Bin}`,
        existing: photos.length,
        onCancel: () => setAddingPhotos(false),
        onDone: (files) => {
          addPhotosFromFiles(files);
          setAddingPhotos(false);
        },
      }} />
    );
  }

  if (wizard.wizardActive) {
    return (
      <PhotoBulkAdd
        initialPhotos={wizard.effectivePhotos ?? []}
        initialGroups={wizard.effectiveGroups ?? null}
        aiSettings={aiSettings}
        aiReady={aiReady}
        canRecord={canTranscribe}
        standalonePage={standalonePage}
        onSaving={onWizardSaving}
        onComplete={() => {
          wizard.exitWizard();
          onInitialPhotosConsumed?.();
          onWizardComplete?.();
        }}
        onExitToForm={() => {
          wizard.exitWizard();
          onInitialPhotosConsumed?.();
        }}
      />
    );
  }

  const areaName = areas.find(a => a.id === areaId)?.name ?? '';
  const renderedHeader = typeof header === 'function'
    ? header({ name, color, items, tags, icon, cardStyle, areaName })
    : header;

  const photoUploadProps = {
    fileInputRef,
    photos,
    photoPreviews,
    onPhotoSelect: handlePhotoSelect,
    onRemovePhoto: handleRemovePhoto,
    onCameraClick: handleCameraClick,
    onFilesDropped: addPhotosFromFiles,
    onMultiFileSelection: hasDraft ? undefined : wizard.promoteFiles,
    analyzing: formBusy,
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className={cn(isFull ? 'flex flex-1 flex-col gap-5' : 'space-y-3', className)}>
      {renderedHeader}

      {isFull ? (
        <>
          <fieldset disabled={voiceBusy} className="min-w-0">
            <PhotoUploadSection {...photoUploadProps} />
          </fieldset>

          <div className="space-y-1.5">
            <PhotoDescription
              inputRef={textRef}
              id="bin-ai-text"
              label="Gegenstände oder Notizen (optional)"
              describedBy={aiTextError ? 'bin-text-error' : 'bin-text-help'}
              invalid={!!aiTextError}
              canRecord={canTranscribe && photos.length > 0}
              onBusyChange={setVoiceBusy}
              disabled={formBusy}
              value={aiInputText}
              onChange={(text) => {
                setAiInputText(text);
                setAiTextError(null);
                setTextFeedback('');
              }}
              placeholder={aiReady && photos.length ? 'Unter den Kabeln liegen die Ersatzteile für meinen 3D-Drucker.' : '2x Hammer\nMaßband'}
              maxLength={5000}
            />
            <p id="bin-text-help" className="text-[12px] text-[var(--text-tertiary)] leading-snug">
              {allowBackground
                ? 'Die KI erhält Fotos und Beschreibung. Nach der Speicherbestätigung kannst du die App schließen.'
                : aiReady && photos.length
                ? 'Erwähne alles Versteckte. Fotos und Text werden an die KI gesendet, wenn du auf „Mit KI ausfüllen“ tippst.'
                : 'Ein Gegenstand pro Zeile oder schreibe eine Notiz.'}
            </p>
            {aiTextError && (
              <p id="bin-text-error" role="alert" className="text-[12px] text-[var(--destructive)]">
                {aiTextError}
              </p>
            )}
            <fieldset disabled={voiceBusy || submitting} className={cn('min-w-0 pt-2', !photos.length && 'hidden')}>
              <BinAiFillSection
                analyzing={analyzing}
                analyzeError={analyzeError}
                analyzeMode={analyzeMode}
                analyzePartialText={analyzePartialText}
                confirmPhase={deferredAiFill.confirmPhase}
                cancelAnalyze={cancelAnalyze}
                aiReady={aiReady}
                showAi={showAi}
                photos={photos}
                name={name}
                items={items}
                filledCount={aiFill.filled.size}
                onBackground={allowBackground ? () => save(true) : undefined}
                onAnalyze={() => {
                  pendingAiTextRef.current = aiInputText.trim();
                  setAiTextError(null);
                  handleAnalyze(aiAnalysisContext());
                }}
                onReanalyze={(prev) => {
                  pendingAiTextRef.current = aiInputText.trim();
                  setAiTextError(null);
                  handleReanalyze(prev, aiAnalysisContext());
                }}
                onConfigureAi={() => setShowAiSetup(true)}
              />
            </fieldset>
            {lines.length > 0 && aiInputText.trim() !== appliedAiTextRef.current && !voiceBusy && (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={() => applyText('items')}>
                  {lines.length} {lines.length === 1 ? 'Gegenstand' : 'Gegenstände'} hinzufügen
                </Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => applyText('notes')}>
                  Zu Notizen verschieben
                </Button>
              </div>
            )}
            {textFeedback && <output className="block text-sm text-[var(--text-secondary)]">{textFeedback}</output>}
          </div>

          {showAiSetup && !aiReady && (
            <BinAiSetupPanel setup={fullSetup} onClose={() => setShowAiSetup(false)} />
          )}

          {/* Name with validation and AI badge */}
          <div
            key={aiFill.keyFor('name')}
            className={cn('space-y-2', aiFill.filled.has('name') && 'ai-field-fill')}
            style={aiFill.styleFor('name', 0)}
          >
            <div className="flex items-center justify-between">
              <label htmlFor="bin-name" className={sectionHeader}>Name{photoName && ' (optional)'}</label>
              {aiFill.filled.has('name') && <AiBadge onUndo={() => handleUndoAiField('name')} />}
            </div>
            <Input
              id="bin-name"
              value={name}
              onChange={(e) => { setName(e.target.value); setNameError(null); }}
              onBlur={() => { if (!name.trim() && !photoName) setNameError('Name ist erforderlich'); }}
              placeholder={photoName || 'z. B. Weihnachtsdeko'}
              maxLength={255}
              required={!photoName}
              aria-invalid={!photoName && !!nameError}
              className={cn(!photoName && nameError && 'border-[var(--destructive)] focus-visible:ring-[var(--destructive)]')}
            />
            {!photoName && nameError && (
              <p role="alert" className="text-[12px] text-[var(--destructive)]">
                {nameError}
              </p>
            )}
          </div>

          {/* Items */}
          <div
            className={cn('space-y-2', aiFill.filled.has('items') && 'ai-field-fill')}
            hidden={!items.length && !aiFill.filled.has('items')}
            style={aiFill.styleFor('items', 1)}
          >
            <ItemList
              items={items}
              onItemsChange={setItems}
              headerExtra={aiFill.filled.has('items') ? <AiBadge onUndo={() => handleUndoAiField('items')} /> : undefined}
              emptyMessage="Noch keine Gegenstände"
            />
          </div>

          <BinMoreOptionsSection
            open={moreOptionsOpen}
            onOpenChange={setMoreOptionsOpen}
            locationId={locationId}
            name={name}
            items={items}
            areaId={areaId}
            setAreaId={setAreaId}
            notes={notes}
            setNotes={setNotes}
            tags={tags}
            setTags={setTags}
            allTags={allTags}
            customFieldDefs={customFieldDefs}
            customFields={customFields}
            setCustomFields={setCustomFields}
            icon={icon}
            setIcon={setIcon}
            color={color}
            setColor={setColor}
            cardStyle={cardStyle}
            setCardStyle={setCardStyle}
            visibility={visibility}
            setVisibility={setVisibility}
            areaName={areaName}
          />
        </>
      ) : (
        <BinCreateOnboardingFields
          locationId={locationId}
          name={name}
          setName={setName}
          items={items}
          setItems={setItems}
          areaId={areaId}
          setAreaId={setAreaId}
          icon={icon}
          setIcon={setIcon}
          color={color}
          setColor={setColor}
          cardStyle={cardStyle}
          setCardStyle={setCardStyle}
          photoUpload={photoUploadProps}
          quickAdd={quickAdd}
          dictation={dictation}
          canTranscribe={canTranscribe}
          showAi={showAi}
        />
      )}

      {/* Inline AI setup (onboarding mode only) */}
      {!isFull && !aiSettingsLoading && (
        <div className="text-left">
          {aiConfiguredInline ? (
            <AiConfiguredIndicator>
              {photos.length > 0 && (
                <span className="text-[var(--text-tertiary)]">— zum Analysieren auf <Sparkles className="h-3 w-3 inline" /> tippen</span>
              )}
            </AiConfiguredIndicator>
          ) : (
            <InlineAiSetup
              expanded={aiExpanded}
              onExpandedChange={setAiExpanded}
              setup={setup}
              label="KI-Analyse einrichten"
            />
          )}
        </div>
      )}

      {/* Footer */}
      {isFull ? (
        <div className={cn('flex gap-2 justify-end', standalonePage
          ? 'sticky bottom-[calc(var(--bottom-bar-height)+var(--safe-bottom))] lg:bottom-0 -mx-4 px-4 py-3 bg-[var(--bg-flat-heavy)] border-t border-[var(--border-subtle)]'
          : stickyDialogFooter)}>
          {showCancel && (
            <Button type="button" variant="ghost" disabled={submitting} onClick={onCancel}>
              Abbrechen
            </Button>
          )}
          <Button type="submit" variant={canSavePhoto && aiReady ? 'outline' : 'default'} disabled={(!name.trim() && !photoName) || busy}>
            {submitting ? 'Wird erstellt...' : (submitLabel ?? (saveAsNote ? 'Mit Notiz speichern' : canSavePhoto ? `${photos.length === 1 ? 'Foto' : 'Fotos'} speichern` : 'Erstellen'))}
          </Button>
        </div>
      ) : (
        <Button
          type="submit"
          disabled={!name.trim() || busy}
          className="w-full rounded-[var(--radius-md)] h-11 text-[15px]"
        >
          {submitting ? 'Wird erstellt...' : (submitLabel ?? `${t.Bin} erstellen`)}
        </Button>
      )}
    </form>
  );
}
