import { useState } from 'react';
import { BulkUpdateDialog } from '@/lib/bulk/BulkUpdateDialog';
import { TagColorPicker } from './TagColorPicker';

interface BulkSetColorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedTagNames: string[];
  onApply: (tags: string[], color: string) => Promise<void>;
}

export function BulkSetColorDialog({ open, onOpenChange, selectedTagNames, onApply }: BulkSetColorDialogProps) {
  const [color, setColor] = useState<string>('');

  return (
    <BulkUpdateDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) setColor('');
        onOpenChange(v);
      }}
      title={`Farbe für ${selectedTagNames.length} ${selectedTagNames.length === 1 ? 'Tag' : 'Tags'} festlegen`}
      description="Wähle eine Farbe, die auf alle ausgewählten Tags angewendet wird."
      selectedIds={selectedTagNames}
      onApply={(tags) => onApply(tags, color)}
      applyDisabled={!color}
      applyLabel="Farbe anwenden"
      loadingLabel="Wird angewendet…"
    >
      <TagColorPicker
        currentColor={color}
        onColorChange={setColor}
        tagName={`${selectedTagNames.length} ${selectedTagNames.length === 1 ? 'Tag' : 'Tags'}`}
        inline
      />
    </BulkUpdateDialog>
  );
}
