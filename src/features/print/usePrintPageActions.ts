import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAreaList } from '@/features/areas/useAreas';
import { useBinList } from '@/features/bins/useBins';
import { useAuth } from '@/lib/auth';
import { computeEffectiveFormat } from './computeEffectiveFormat';
import { expandBinsByCopies } from './expandBins';
import type { LabelFormat } from './labelFormats';
import {
  applyOrientation,
  computeLabelsPerPage,
  computePageSize,
  DEFAULT_LABEL_FORMAT,
  getOrientation,
} from './labelFormats';
import { defaultGrid, makePaper, type PaperGrid } from './paper';
import { inchesToMm, mmToInches } from './pdfUnits';
import { useBinSelection } from './useBinSelection';
import type {
  CustomState,
  DisplayUnit,
  ItemListOptions,
  LabelOptions,
  NameCardOptions,
  PrintMode,
  QrStyleOptions,
} from './usePrintSettings';
import {
  DEFAULT_ITEM_LIST_OPTIONS,
  DEFAULT_NAME_CARD_OPTIONS,
  DEFAULT_QR_STYLE,
  usePrintSettings,
} from './usePrintSettings';

const CUSTOM_FIELDS: {
  label: string;
  key: keyof LabelFormat;
  minIn: number;
  max?: string;
  stepIn: string;
  stepMm: string;
  isNumber?: boolean;
  isDimensional: boolean;
}[] = [
  {
    label: 'Seitenbreite',
    key: 'pageWidth',
    minIn: 1,
    stepIn: '0.5',
    stepMm: '10',
    isNumber: true,
    isDimensional: true,
  },
  {
    label: 'Seitenhöhe',
    key: 'pageHeight',
    minIn: 1,
    stepIn: '0.5',
    stepMm: '10',
    isNumber: true,
    isDimensional: true,
  },
  { label: 'Etikettenbreite', key: 'cellWidth', minIn: 0.1, stepIn: '0.0625', stepMm: '1', isDimensional: true },
  {
    label: 'Etikettenhöhe',
    key: 'cellHeight',
    minIn: 0.1,
    stepIn: '0.0625',
    stepMm: '1',
    isDimensional: true,
  },
  {
    label: 'Spalten',
    key: 'columns',
    minIn: 1,
    max: '10',
    stepIn: '1',
    stepMm: '1',
    isNumber: true,
    isDimensional: false,
  },
  { label: 'QR-Größe', key: 'qrSize', minIn: 0.1, stepIn: '0.0625', stepMm: '1', isDimensional: true },
  { label: 'Oberer Rand', key: 'pageMarginTop', minIn: 0, stepIn: '0.0625', stepMm: '1', isDimensional: true },
  {
    label: 'Unterer Rand',
    key: 'pageMarginBottom',
    minIn: 0,
    stepIn: '0.0625',
    stepMm: '1',
    isDimensional: true,
  },
  {
    label: 'Linker Rand',
    key: 'pageMarginLeft',
    minIn: 0,
    stepIn: '0.0625',
    stepMm: '1',
    isDimensional: true,
  },
  {
    label: 'Rechter Rand',
    key: 'pageMarginRight',
    minIn: 0,
    stepIn: '0.0625',
    stepMm: '1',
    isDimensional: true,
  },
];

export { CUSTOM_FIELDS };

export interface SelectionState {
  selectedIds: Set<string>;
  selectedBins: import('@/types').Bin[];
  toggleBin: (id: string) => void;
  selectAll: () => void;
  selectNone: () => void;
  toggleArea: (areaId: string | null) => void;
}

export interface FormatState {
  paper: PaperGrid;
  updatePaper: (change: Partial<PaperGrid>) => void;
  chooseMode: (mode: 'paper' | 'stickers' | 'custom') => void;
  output: LabelFormat;
  options: LabelOptions;
  labels: boolean;
  setOffset: (offset: number) => void;
  setCuts: (enabled: boolean) => void;
  fill: boolean;
  setFill: (enabled: boolean) => void;
  single: boolean;
  formatKey: string;
  baseFormat: LabelFormat;
  effectiveOrientation: 'landscape' | 'portrait';
  customState: CustomState;
  displayUnit: DisplayUnit;
  savedPresets: LabelFormat[];
  handleFormatChange: (key: string) => void;
  toggleCustomize: () => void;
  updateOverride: (key: keyof LabelFormat, raw: string) => void;
  getOverrideValue: (key: keyof LabelFormat) => string;
  toggleOrientation: () => void;
  updateDisplayUnit: (unit: DisplayUnit) => void;
  handleSavePreset: (name: string) => void;
  handleDeletePreset: (key: string) => void;
}

export function usePrintPageActions() {
  const { bins: allBins, isLoading: binsLoading } = useBinList(undefined, 'name');
  const { activeLocationId } = useAuth();
  const { areas } = useAreaList(activeLocationId);
  const {
    settings,
    update,
    isLoading: settingsLoading,
    updateFormatKey,
    updateCustomState,
    updateLabelOptions,
    updateOrientation,
    updateDisplayUnit,
    updateQrStyle,
    addPreset,
    removePreset,
    updatePrintMode: setPrintMode,
    updateItemListOptions,
    updateNameCardOptions,
    updateCopies,
  } = usePrintSettings();
  const selection = useBinSelection(allBins);
  const [searchParams] = useSearchParams();

  const [binsExpanded, setBinsExpanded] = useState(false);
  const [formatExpanded, setFormatExpanded] = useState(true);
  const [optionsExpanded, setOptionsExpanded] = useState(false);
  const [qrStyleExpanded, setQrStyleExpanded] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [itemListOptionsExpanded, setItemListOptionsExpanded] = useState(true);
  const [nameCardOptionsExpanded, setNameCardOptionsExpanded] = useState(true);

  const {
    formatKey,
    customState,
    labelOptions:savedOptions,
    presets: savedPresets,
    qrStyle: savedQrStyle,
    printMode: savedPrintMode,
    itemListOptions: savedItemListOptions,
  } = settings;
  const qrProfile=settings.qrProfile??'scan';
  const optimized=qrProfile==='scan';
  const labelOptions=optimized&&savedOptions.showQrCode?{...savedOptions,showIcon:false,showColorSwatch:false}:savedOptions;
  const qrStyle = optimized?DEFAULT_QR_STYLE:savedQrStyle ?? DEFAULT_QR_STYLE;
  const displayUnit: DisplayUnit = settings.displayUnit ?? 'in';
  const printMode: PrintMode = savedPrintMode ?? 'labels';
  const itemListOptions = savedItemListOptions ?? DEFAULT_ITEM_LIST_OPTIONS;
  const nameCardOptions = settings.nameCardOptions ?? DEFAULT_NAME_CARD_OPTIONS;
  const copies = settings.copies ?? 1;

  const modeInitRef = useRef(false);
  useEffect(() => {
    if (modeInitRef.current || settingsLoading) return;
    const modeParam = searchParams.get('mode');
    if (modeParam === 'items' && printMode !== 'items') {
      setPrintMode('items');
    } else if (modeParam === 'names' && printMode !== 'names') {
      setPrintMode('names');
    }
    modeInitRef.current = true;
  }, [settingsLoading]);

  const paper = settings.paper ?? defaultGrid;
  const isPaper = formatKey === 'paper';
  const {
    baseFormat,
    orientedBase,
    labelFormat: layout,
    iconSize,
    effectiveOrientation,
  } = computeEffectiveFormat(
    formatKey,
    settings.orientation,
    customState,
    labelOptions.fontScale,
    isPaper ? [makePaper(paper, settings.orientation)] : savedPresets,
  );
  const capacity = computeLabelsPerPage(layout);
  const [offset, setOffset] = useState(0);
  const [fill, setFill] = useState(false);
  const labels = printMode === 'labels';
  const single = selection.selectedBins.length === 1;
  const startOffset = labels ? Math.min(offset, capacity - 1) : 0;
  const labelFormat = {
    ...layout,
    startOffset,
    cutLines: labels && (isPaper ? (settings.cutLines ?? true) : (settings.stickerCuts ?? false)),
  };
  const effectiveCopies = labels && single && fill && capacity > 1 ? capacity - startOffset : copies;
  const expandedBins = useMemo(
    () =>
      printMode === 'items'
        ? selection.selectedBins
        : expandBinsByCopies(selection.selectedBins, effectiveCopies),
    [selection.selectedBins, effectiveCopies, printMode],
  );

  function updatePaper(change: Partial<PaperGrid>) {
    update({ paper: { ...paper, ...change } });
    setOffset(0);
  }

  function chooseMode(mode: 'paper' | 'stickers' | 'custom') {
    setOffset(0);
    setFill(false);
    if (mode === 'custom') {
      update({
        formatKey: isPaper ? 'a4' : formatKey,
        customState: { customizing: true, overrides: seedOverrides(layout) },
        displayUnit: 'mm',
      });
    } else {
      update({
        formatKey: mode === 'paper' ? 'paper' : (settings.stickerKey ?? DEFAULT_LABEL_FORMAT),
        orientation: undefined,
        customState: { customizing: false, overrides: {} },
      });
    }
  }

  function seedOverrides(fmt: LabelFormat): Partial<LabelFormat> {
    const { width, height } = computePageSize(fmt);
    return {
      pageWidth: fmt.pageWidth ?? width,
      pageHeight: fmt.pageHeight ?? height,
      cellWidth: fmt.cellWidth,
      cellHeight: fmt.cellHeight,
      columns: fmt.columns,
      qrSize: fmt.qrSize,
      pageMarginTop: fmt.pageMarginTop,
      pageMarginBottom: fmt.pageMarginBottom,
      pageMarginLeft: fmt.pageMarginLeft,
      pageMarginRight: fmt.pageMarginRight,
    };
  }

  function handleFormatChange(key: string) {
    setOffset(0);
    update({
      formatKey: key,
      ...(key.startsWith('avery-') ? { stickerKey: key } : {}),
      customState: { customizing: false, overrides: {} },
      orientation: undefined,
    });
  }

  function toggleCustomize() {
    if (!customState.customizing) {
      updateCustomState({ customizing: true, overrides: seedOverrides(orientedBase) });
    } else {
      updateCustomState({ customizing: false, overrides: {} });
    }
  }

  function updateOverride(key: keyof LabelFormat, raw: string) {
    if (!raw.trim()) return;
    const num = parseFloat(raw);
    if (Number.isNaN(num)) return;
    const field = CUSTOM_FIELDS.find((f) => f.key === key);
    const inValue = displayUnit === 'mm' && field?.isDimensional ? mmToInches(num) : num;
    const clamped =
      key === 'columns'
        ? Math.max(1, Math.min(10, Math.round(inValue)))
        : Math.max(field?.minIn ?? 0, inValue);
    const value = field?.isNumber ? clamped : `${clamped}in`;
    updateCustomState({ ...customState, overrides: { ...customState.overrides, [key]: value } });
  }

  function getOverrideValue(key: keyof LabelFormat): string {
    const val = customState.overrides[key];
    if (val === undefined) return '';
    const field = CUSTOM_FIELDS.find((f) => f.key === key);
    const inValue = typeof val === 'number' ? val : parseFloat(String(val).replace(/in$/, ''));
    if (displayUnit === 'mm' && field?.isDimensional) {
      return String(inchesToMm(inValue));
    }
    return String(inValue);
  }

  function handleSavePreset(name: string) {
    if (!name.trim()) return;
    const key = `custom-${Date.now()}`;
    const preset: LabelFormat = { ...layout, key, name: name.trim() };
    addPreset(preset);
    updateFormatKey(key);
    updateCustomState({ customizing: false, overrides: {} });
  }

  function handleDeletePreset(key: string) {
    removePreset(key);
    if (formatKey === key) {
      updateFormatKey(DEFAULT_LABEL_FORMAT);
    }
  }

  function toggleOrientation() {
    setOffset(0);
    const next = effectiveOrientation === 'landscape' ? 'portrait' : 'landscape';
    if (isPaper) {
      updateOrientation(next);
      return;
    }
    const value = next === getOrientation(baseFormat) ? undefined : next;
    updateOrientation(value);
    if (customState.customizing) {
      const oriented = applyOrientation(baseFormat, value);
      updateCustomState({ customizing: true, overrides: seedOverrides(oriented) });
    }
  }

  function handleUpdateLabelOption<K extends keyof LabelOptions>(key: K, value: LabelOptions[K]) {
    updateLabelOptions({ ...savedOptions, [key]: value });
  }

  function handleUpdateQrStyle(style: QrStyleOptions) {
    updateQrStyle(style);
  }

  function handleUpdateItemListOption<K extends keyof ItemListOptions>(key: K, value: ItemListOptions[K]) {
    updateItemListOptions({ ...itemListOptions, [key]: value });
  }

  function handleUpdateNameCardOption<K extends keyof NameCardOptions>(key: K, value: NameCardOptions[K]) {
    updateNameCardOptions({ ...nameCardOptions, [key]: value });
  }

  const isLoading = binsLoading || settingsLoading;

  const format: FormatState = {
    paper,
    updatePaper,
    chooseMode,
    output: labelFormat,
    options: labelOptions,
    labels,
    setOffset,
    setCuts: (cutLines) => update(isPaper ? { cutLines } : { stickerCuts: cutLines }),
    fill: fill && single && capacity > 1,
    setFill,
    single,
    formatKey,
    baseFormat,
    effectiveOrientation,
    customState,
    displayUnit,
    savedPresets,
    handleFormatChange,
    toggleCustomize,
    updateOverride,
    getOverrideValue,
    toggleOrientation,
    updateDisplayUnit,
    handleSavePreset,
    handleDeletePreset,
  };

  const labelSheetProps = {
    bins: expandedBins,
    format: labelFormat,
    labelDirection: labelOptions.labelDirection,
    showColorSwatch: labelOptions.showColorSwatch,
    iconSize,
    showQrCode: labelOptions.showQrCode,
    showBinName: labelOptions.showBinName,
    showIcon: labelOptions.showIcon,
    showBinCode: labelOptions.showBinCode,
    textAlign: labelOptions.textAlign,
    qrStyle,
  };

  const itemSheetProps = {
    bins: selection.selectedBins,
    areas,
    qrStyle,
    ...itemListOptions,
  };

  const nameSheetProps = {
    bins: expandedBins,
    format: labelFormat,
    showIcon: nameCardOptions.showIcon,
    showColor: nameCardOptions.showColor,
    sizingMode: nameCardOptions.sizingMode,
    fontScale: nameCardOptions.fontScale,
  };

  async function handleDownloadPDF() {
    if (pdfLoading || expandedBins.length === 0) return;
    setPdfLoading(true);
    try {
      if (printMode === 'names') {
        const { downloadNamePDF } = await import('./downloadNamePDF');
        await downloadNamePDF({ bins: expandedBins, format: labelFormat, nameCardOptions });
      } else {
        const { downloadLabelPDF } = await import('./downloadLabelPDF');
        await downloadLabelPDF({ bins: expandedBins, format: labelFormat, labelOptions, iconSize, qrStyle });
      }
    } finally {
      setPdfLoading(false);
    }
  }

  return {
    allBins,
    areas,
    isLoading,
    selection,
    format,
    labelOptions,
    handleUpdateLabelOption,
    qrStyle,
    handleUpdateQrStyle,
    qrProfile,
    setQrProfile:(profile:'scan'|'custom')=>update({qrProfile:profile}),
    printMode,
    handlePrintModeChange: setPrintMode,
    itemListOptions,
    handleUpdateItemListOption,
    itemSheetProps,
    nameCardOptions,
    handleUpdateNameCardOption,
    copies,
    updateCopies: (n: number) => {
      setFill(false);
      updateCopies(n);
    },
    expandedBins,
    expandedBinCount: expandedBins.length,
    nameSheetProps,
    ui: {
      binsExpanded,
      setBinsExpanded,
      formatExpanded,
      setFormatExpanded,
      optionsExpanded,
      setOptionsExpanded,
      qrStyleExpanded,
      setQrStyleExpanded,
      itemListOptionsExpanded,
      setItemListOptionsExpanded,
      nameCardOptionsExpanded,
      setNameCardOptionsExpanded,
    },
    pdfLoading,
    handleDownloadPDF,
    labelSheetProps,
  };
}
