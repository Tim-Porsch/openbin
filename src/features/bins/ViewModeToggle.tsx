import { Grid3x3, Images, LayoutGrid, Table2 } from 'lucide-react';
import { OptionGroup, type OptionGroupOption } from '@/components/ui/option-group';
import type { ViewMode } from './useViewMode';

const VIEW_OPTIONS: OptionGroupOption<ViewMode>[] = [
  { key: 'gallery', label: 'Galerie', icon: Images },
  { key: 'grid', label: 'Raster', icon: LayoutGrid },
  { key: 'compact', label: 'Kompakt', icon: Grid3x3 },
  { key: 'table', label: 'Tabelle', icon: Table2 },
];

export function ViewModeToggle({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  return (
    <OptionGroup
      options={VIEW_OPTIONS}
      value={value}
      onChange={onChange}
      iconOnly
      size="sm"
    />
  );
}
