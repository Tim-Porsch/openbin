import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { DEFAULT_ICON, ICON_MAP, ICON_NAMES, resolveIcon } from '@/lib/iconMap';
import { cn } from '@/lib/utils';

const labels: Record<string, string> = {
  Package: 'Paket', Box: 'Würfel', Archive: 'Archiv', Wrench: 'Schraubenschlüssel', Shirt: 'T-Shirt',
  Book: 'Buch', Utensils: 'Besteck', Laptop: 'Laptop', Camera: 'Kamera', Music: 'Musik',
  Heart: 'Herz', Star: 'Stern', Home: 'Haus', Car: 'Auto', Bike: 'Fahrrad', Plane: 'Flugzeug',
  Briefcase: 'Aktentasche', ShoppingBag: 'Einkaufstasche', Gift: 'Geschenk', Lightbulb: 'Glühbirne',
  Scissors: 'Schere', Hammer: 'Hammer', Paintbrush: 'Pinsel', Leaf: 'Blatt', Apple: 'Apfel',
  Coffee: 'Kaffee', Wine: 'Wein', Baby: 'Baby', Dog: 'Hund', Cat: 'Katze',
};

interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const CurrentIcon = resolveIcon(value);
  const displayName = labels[value] ?? labels[DEFAULT_ICON];

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Symbol: ${displayName}`}
        className="row w-full px-3.5 py-2.5 rounded-[var(--radius-sm)] text-[15px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors border border-[var(--border-flat)]"
      >
        <CurrentIcon className="h-5 w-5 text-[var(--text-tertiary)]" />
        <span className="flex-1 text-left">{displayName}</span>
        {open ? <ChevronUp className="h-4 w-4 text-[var(--text-tertiary)]" /> : <ChevronDown className="h-4 w-4 text-[var(--text-tertiary)]" />}
      </button>
      {open && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-1.5 p-2 rounded-[var(--radius-sm)] border border-[var(--border-flat)] bg-[var(--bg-elevated)]">
          {ICON_NAMES.map((name) => {
            const Icon = ICON_MAP[name];
            const isSelected = (value || DEFAULT_ICON) === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  onChange(name === DEFAULT_ICON ? '' : name);
                  setOpen(false);
                }}
                title={labels[name]}
                aria-label={labels[name]}
                aria-pressed={isSelected}
                className={cn(
                  'flex items-center justify-center p-3 rounded-[var(--radius-sm)] transition-colors',
                  isSelected
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                )}
              >
                <Icon className="h-5 w-5" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
