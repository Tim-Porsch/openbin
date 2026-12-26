export interface ShortcutDef {
  id: string;
  label: string;
  category: 'navigation' | 'action' | 'general';
  keys: string;
  icon?: string;
}

export const SHORTCUTS: ShortcutDef[] = [
  { id: 'go-home', label: 'Zur Startseite', category: 'navigation', keys: 'g h' },
  { id: 'go-bins', label: 'Zu den Kisten', category: 'navigation', keys: 'g b' },
  { id: 'go-scan', label: 'QR-Code scannen', category: 'action', keys: 'g s' },
  { id: 'go-print', label: 'Zum Drucken', category: 'navigation', keys: 'g p' },
  { id: 'go-locations', label: 'Zu den Standorten', category: 'navigation', keys: 'g l' },
  { id: 'go-items', label: 'Zu den Gegenständen', category: 'navigation', keys: 'g i' },
  { id: 'go-tags', label: 'Zu den Tags', category: 'navigation', keys: 'g t' },
  { id: 'go-settings', label: 'Zu den Einstellungen', category: 'navigation', keys: 'g e' },
  { id: 'new-bin', label: 'Kiste erstellen', category: 'action', keys: 'n' },
  { id: 'focus-search', label: 'Suche fokussieren', category: 'action', keys: '/' },
  { id: 'select-all', label: 'Alle auswählen', category: 'action', keys: 'mod+a' },
  { id: 'ask-ai', label: 'KI fragen', category: 'action', keys: 'mod+j' },
  { id: 'command-palette', label: 'Befehlspalette', category: 'general', keys: 'mod+k' },
  { id: 'toggle-sidebar', label: 'Seitenleiste umschalten', category: 'general', keys: '[' },
  { id: 'shortcuts-help', label: 'Tastenkürzel', category: 'general', keys: '?' },
];

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);

export function formatKeys(keys: string): string[] {
  return keys.split(' ').map((part) => {
    if (part.startsWith('mod+')) {
      const key = part.slice(4).toUpperCase();
      return isMac ? `\u2318${key}` : `Ctrl+${key}`;
    }
    return part.toUpperCase();
  });
}

const CATEGORY_ORDER: ShortcutDef['category'][] = ['navigation', 'action', 'general'];
const CATEGORY_LABELS: Record<ShortcutDef['category'], string> = {
  navigation: 'Navigation',
  action: 'Aktionen',
  general: 'Allgemein',
};

export function groupedShortcuts(): { category: string; items: ShortcutDef[] }[] {
  return CATEGORY_ORDER.map((cat) => ({
    category: CATEGORY_LABELS[cat],
    items: SHORTCUTS.filter((s) => s.category === cat),
  }));
}
