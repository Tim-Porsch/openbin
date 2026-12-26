import { ArrowRightLeft, Clipboard, ClipboardPaste, Copy, Eye, List, MapPin, Paintbrush, Pin, Printer, Shuffle, Sparkles, Tag, Trash2 } from 'lucide-react';
import type { BulkAction } from '@/lib/bulk/BulkActionBar';
import { DEFAULT_TERMINOLOGY, type Terminology } from '@/lib/terminology';

export interface BuildBinBulkActionsArgs {
  isAdmin: boolean;
  pinLabel: string;
  aiEnabled?: boolean;
  aiGated?: boolean;
  canCopyStyle: boolean;
  canPasteStyle: boolean;
  showPrint?: boolean;
  showReorganize?: boolean;
  onTag: () => void;
  onMove: () => void;
  onDelete: () => void;
  onAppearance: () => void;
  onVisibility: () => void;
  onMoveLocation: () => void;
  onPin: () => void;
  onDuplicate: () => void;
  onCustomFields?: () => void;
  onCopyStyle?: () => void;
  onPasteStyle?: () => void;
  onAskAi?: () => void;
  onReorganize?: () => void;
  onPrint?: () => void;
  terminology?: Pick<Terminology, 'Location'>;
}

export function buildBinBulkActions(args: BuildBinBulkActionsArgs): BulkAction[] {
  const showStyleDivider = Boolean(args.canCopyStyle || args.canPasteStyle);
  const locationTerm = args.terminology?.Location ?? DEFAULT_TERMINOLOGY.Location;
  return [
    { id: 'tag', icon: Tag, label: 'Tags', onClick: args.onTag, group: 'primary', show: args.isAdmin },
    { id: 'move', icon: MapPin, label: 'Verschieben', onClick: args.onMove, group: 'primary', show: args.isAdmin },
    { id: 'print', icon: Printer, label: 'Drucken', onClick: args.onPrint ?? (() => {}), group: 'primary', show: Boolean(args.showPrint && args.onPrint) },
    { id: 'delete', icon: Trash2, label: 'Löschen', onClick: args.onDelete, group: 'primary', show: args.isAdmin, danger: true },
    { id: 'ai', icon: Sparkles, label: 'KI fragen', onClick: args.onAskAi ?? (() => {}), group: 'primary', show: Boolean((args.aiEnabled || args.aiGated) && args.onAskAi) },
    { id: 'appearance', icon: Paintbrush, label: 'Darstellung', onClick: args.onAppearance, group: 'more', show: args.isAdmin },
    { id: 'visibility', icon: Eye, label: 'Sichtbarkeit ändern', onClick: args.onVisibility, group: 'more', show: args.isAdmin },
    { id: 'moveLocation', icon: ArrowRightLeft, label: `${locationTerm} wechseln`, onClick: args.onMoveLocation, group: 'more', show: args.isAdmin },
    { id: 'pin', icon: Pin, label: args.pinLabel, onClick: args.onPin, group: 'more', show: args.isAdmin },
    { id: 'duplicate', icon: Copy, label: 'Duplizieren', onClick: args.onDuplicate, group: 'more', show: args.isAdmin },
    { id: 'reorganize', icon: Shuffle, label: 'Neu organisieren', onClick: args.onReorganize ?? (() => {}), group: 'more', show: Boolean(args.aiEnabled && args.showReorganize && args.onReorganize) },
    { id: 'customFields', icon: List, label: 'Eigene Felder', onClick: args.onCustomFields ?? (() => {}), group: 'more', show: Boolean(args.isAdmin && args.onCustomFields) },
    { id: 'copyStyle', icon: Clipboard, label: 'Stil kopieren', onClick: args.onCopyStyle ?? (() => {}), group: 'more', show: Boolean(args.canCopyStyle && args.onCopyStyle), dividerBefore: showStyleDivider },
    { id: 'pasteStyle', icon: ClipboardPaste, label: 'Stil einfügen', onClick: args.onPasteStyle ?? (() => {}), group: 'more', show: Boolean(args.canPasteStyle && args.onPasteStyle), dividerBefore: showStyleDivider && !args.canCopyStyle },
  ];
}
