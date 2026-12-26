import { useCallback, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '@/lib/storageKeys';

export type AdminFieldKey =
  | 'email' | 'role' | 'plan' | 'status'
  | 'bins' | 'locations' | 'storage' | 'created'
  | 'lastActive' | 'items' | 'photos' | 'scans30d'
  | 'aiCredits' | 'apiKeys' | 'apiRequests7d'
  | 'binPct' | 'storagePct' | 'binsCreated7d' | 'accountAge';

const DEFAULT_VISIBILITY: Record<AdminFieldKey, boolean> = {
  email: true, role: true, plan: true, status: true,
  bins: true, locations: true, storage: true, created: true,
  lastActive: false, items: false, photos: false, scans30d: false,
  aiCredits: false, apiKeys: false, apiRequests7d: false,
  binPct: false, storagePct: false, binsCreated7d: false, accountAge: false,
};

export const ADMIN_FIELD_LABELS: Record<AdminFieldKey, string> = {
  email: 'E-Mail', role: 'Rolle', plan: 'Tarif', status: 'Status',
  bins: 'Kisten', locations: 'Standorte', storage: 'Speicher', created: 'Erstellt',
  lastActive: 'Zuletzt aktiv', items: 'Gegenstände', photos: 'Fotos', scans30d: 'Scans (30T)',
  aiCredits: 'KI-Credits', apiKeys: 'API-Schlüssel', apiRequests7d: 'API-Anfragen (7T)',
  binPct: 'Kisten %', storagePct: 'Speicher %', binsCreated7d: 'Neue Kisten (7T)', accountAge: 'Alter',
};

export const TOGGLEABLE_FIELDS: AdminFieldKey[] = [
  'email', 'role', 'bins', 'locations', 'storage', 'created',
  'lastActive', 'items', 'photos', 'scans30d',
  'aiCredits', 'apiKeys', 'apiRequests7d',
  'binPct', 'storagePct', 'binsCreated7d', 'accountAge',
];

function readStored(): Record<AdminFieldKey, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ADMIN_COLUMN_VISIBILITY);
    if (!raw) return { ...DEFAULT_VISIBILITY };
    return { ...DEFAULT_VISIBILITY, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_VISIBILITY };
  }
}

export function useAdminColumnVisibility() {
  const [visibility, setVisibility] = useState<Record<AdminFieldKey, boolean>>(readStored);

  const toggleField = useCallback((field: AdminFieldKey) => {
    setVisibility((prev) => {
      const next = { ...prev, [field]: !prev[field] };
      localStorage.setItem(STORAGE_KEYS.ADMIN_COLUMN_VISIBILITY, JSON.stringify(next));
      return next;
    });
  }, []);

  const isVisible = useCallback(
    (field: AdminFieldKey): boolean => visibility[field],
    [visibility],
  );

  const visibleCount = useMemo(
    () => TOGGLEABLE_FIELDS.filter((f) => visibility[f]).length,
    [visibility],
  );

  return { visibility, toggleField, isVisible, visibleCount };
}
