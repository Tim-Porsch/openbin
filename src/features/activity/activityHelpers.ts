import {
  ArrowRightLeft,
  Image,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { createElement } from 'react';
import type { Terminology } from '@/lib/terminology';
import type { ActivityLogEntry } from '@/types';

export type EntityTypeFilter = '' | 'bin' | 'area' | 'member' | 'location';

export const ENTITY_TYPE_FILTERS: { value: EntityTypeFilter; label: string; tKey?: keyof Terminology }[] = [
  { value: '', label: 'Alle' },
  { value: 'bin', label: 'Kisten', tKey: 'Bins' },
  { value: 'area', label: 'Bereiche', tKey: 'Areas' },
  { value: 'member', label: 'Mitglieder' },
  { value: 'location', label: 'Standort', tKey: 'Location' },
];

export function getEntityTypeLabel(entityType: string, t: Terminology): string {
  if (entityType === 'bin') return t.Bin;
  if (entityType === 'area') return t.Area;
  if (entityType === 'member') return 'Mitglied';
  if (entityType === 'location') return t.Location;
  return entityType;
}

export function getActionIcon(entry: ActivityLogEntry): ReactNode {
  const cls = 'h-3 w-3';
  const { action, entity_type } = entry;
  if (action === 'create') return createElement(Plus, { className: cls });
  if (action === 'update') return createElement(Pencil, { className: cls });
  if (action === 'delete' || action === 'permanent_delete') return createElement(Trash2, { className: cls });
  if (action === 'restore') return createElement(RotateCcw, { className: cls });
  if (action === 'add_photo') return createElement(Image, { className: cls });
  if (action === 'delete_photo') return createElement(Image, { className: cls });
  if (action === 'move_in' || action === 'move_out') return createElement(ArrowRightLeft, { className: cls });
  if (action === 'join') return createElement(LogIn, { className: cls });
  if (action === 'leave') return createElement(LogOut, { className: cls });
  if (action === 'remove_member') return createElement(UserMinus, { className: cls });
  if (action === 'change_role') return createElement(Users, { className: cls });
  if (action === 'regenerate_invite') return createElement(RotateCcw, { className: cls });
  if (entity_type === 'area') return createElement(MapPin, { className: cls });
  if (entity_type === 'member') return createElement(Users, { className: cls });
  return createElement(Package, { className: cls });
}

export function getActionColor(action: string): string {
  if (action === 'create') return 'text-[var(--color-success)]';
  if (action === 'delete' || action === 'permanent_delete') return 'text-[var(--destructive)]';
  if (action === 'restore') return 'text-[var(--accent)]';
  if (action === 'update') return 'text-[var(--color-warning)]';
  if (action === 'move_in' || action === 'move_out') return 'text-[var(--color-info)]';
  return 'text-[var(--text-tertiary)]';
}

const ACTION_BADGE_LABELS: Record<string, string> = {
  create: 'Erstellt',
  update: 'Geändert',
  delete: 'Gelöscht',
  permanent_delete: 'Gelöscht',
  restore: 'Wiederhergestellt',
  add_photo: 'Foto',
  delete_photo: 'Foto',
  move_in: 'Verschoben',
  move_out: 'Verschoben',
  join: 'Beigetreten',
  leave: 'Verlassen',
  remove_member: 'Entfernt',
  change_role: 'Rolle',
  regenerate_invite: 'Einladung',
};

export function getActionBadgeLabel(action: string): string {
  if (ACTION_BADGE_LABELS[action]) return ACTION_BADGE_LABELS[action];
  return action.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export function getActionLabel(entry: ActivityLogEntry, t: Terminology): string {
  const name = entry.entity_name ? `"${entry.entity_name}"` : '';
  const { action, entity_type } = entry;

  if (entity_type === 'bin') {
    if (action === 'create') return `hat ${t.Bin} ${name} erstellt`;
    if (action === 'update') return `hat ${t.Bin} ${name} aktualisiert`;
    if (action === 'delete') return `hat ${t.Bin} ${name} gelöscht`;
    if (action === 'restore') return `hat ${t.Bin} ${name} wiederhergestellt`;
    if (action === 'permanent_delete') return `hat ${t.Bin} ${name} endgültig gelöscht`;
    if (action === 'move_in' || action === 'move_out') {
      const from = entry.changes?.location?.old;
      const to = entry.changes?.location?.new;
      return `hat ${t.Bin} ${name} von ${from ?? '?'} nach ${to ?? '?'} verschoben`;
    }
    if (action === 'add_photo') return `hat ein Foto zu ${t.Bin} ${name} hinzugefügt`;
    if (action === 'delete_photo') return `hat ein Foto von ${t.Bin} ${name} entfernt`;
  }
  if (entity_type === 'area') {
    if (action === 'create') return `hat ${t.Area} ${name} erstellt`;
    if (action === 'update') return `hat ${t.Area} in ${name} umbenannt`;
    if (action === 'delete') return `hat ${t.Area} ${name} gelöscht`;
  }
  if (entity_type === 'member') {
    if (action === 'join') return `ist dem ${t.Location} beigetreten`;
    if (action === 'leave') return `hat den ${t.Location} verlassen`;
    if (action === 'remove_member') return `hat ${name} entfernt`;
    if (action === 'change_role') return `hat die Rolle von ${name} geändert`;
  }
  if (entity_type === 'location') {
    if (action === 'create') return `hat ${t.Location} ${name} erstellt`;
    if (action === 'update') return `hat ${t.Location} ${name} aktualisiert`;
    if (action === 'regenerate_invite') return 'hat den Einladungscode neu generiert';
  }

  return `${action} ${entity_type} ${name}`;
}

const ITEM_FIELDS = new Set(['items_added', 'items_removed', 'items_renamed', 'items']);
const SKIP_FIELDS = new Set(['location', 'area_id', 'items_quantity']);

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  notes: 'Notizen',
  tags: 'Tags',
  icon: 'Symbol',
  color: 'Farbe',
  visibility: 'Sichtbarkeit',
  card_style: 'Stil',
  items_quantity: 'Menge',
};

export function renderChangeDiff(entry: ActivityLogEntry, t?: Terminology): { field: string; old: string; new: string }[] | null {
  if (!entry.changes) return null;

  const fieldDiffs = Object.entries(entry.changes)
    .filter(([f]) => !ITEM_FIELDS.has(f) && !SKIP_FIELDS.has(f))
    .map(([field, diff]) => {
      const label = field === 'area' ? (t?.Area ?? 'Bereich') : (FIELD_LABELS[field] ?? field);
      const formatVal = (val: unknown) => {
        if (field === 'card_style') {
          try {
            const parsed = typeof val === 'string' ? JSON.parse(val) : val;
            return (parsed?.variant as string) || 'default';
          } catch {
            return String(val || 'default');
          }
        }
        return String(val ?? '–');
      };
      return { field: label, old: formatVal(diff.old), new: formatVal(diff.new) };
    });

  const itemDiffs: { field: string; old: string; new: string }[] = [];
  const c = entry.changes;

  if (c.items_added) {
    const added = c.items_added.new as string[] | null;
    if (added && added.length > 0) {
      itemDiffs.push({ field: '+ Gegenstände', old: '', new: added.join(', ') });
    }
  }
  if (c.items_removed) {
    const removed = c.items_removed.old as string[] | null;
    if (removed && removed.length > 0) {
      itemDiffs.push({ field: '− Gegenstände', old: removed.join(', '), new: '' });
    }
  }
  if (c.items_renamed) {
    const renamed = c.items_renamed;
    if (Array.isArray(renamed.new)) {
      for (const pair of renamed.new as Array<{ old: string; new: string }>) {
        itemDiffs.push({ field: 'umbenannt', old: String(pair.old), new: String(pair.new) });
      }
    } else {
      itemDiffs.push({
        field: 'umbenannt',
        old: String(renamed.old ?? ''),
        new: String(renamed.new ?? ''),
      });
    }
  }

  const allDiffs = [...fieldDiffs, ...itemDiffs];
  return allDiffs.length > 0 ? allDiffs : null;
}

export function getEntityDescription(entry: ActivityLogEntry, t: Terminology): string {
  const name = entry.entity_name ? `"${entry.entity_name}"` : '';
  const { action, entity_type } = entry;

  if (entity_type === 'bin') {
    if (action === 'move_in' || action === 'move_out') {
      const from = entry.changes?.location?.old;
      const to = entry.changes?.location?.new;
      return `${t.Bin} ${name} von ${from ?? '?'} nach ${to ?? '?'}`;
    }
    if (action === 'add_photo' || action === 'delete_photo') {
      return `Foto an ${t.Bin} ${name}`;
    }
    return `${t.Bin} ${name}`;
  }
  if (entity_type === 'area') return `${t.Area} ${name}`;
  if (entity_type === 'member') {
    if (action === 'join') return `${t.Location}`;
    if (action === 'leave') return `${t.Location}`;
    if (action === 'remove_member') return name;
    if (action === 'change_role') return `Rolle für ${name}`;
    return name;
  }
  if (entity_type === 'location') {
    if (action === 'regenerate_invite') return 'Einladungscode';
    return `${t.Location} ${name}`;
  }
  return `${entity_type} ${name}`;
}

type ScalarField = 'name' | 'notes' | 'tags' | 'icon' | 'color' | 'visibility' | 'card_style';

const SCALAR_LABEL_MAP: Record<ScalarField, string> = {
  name: 'Name',
  notes: 'Notizen',
  tags: 'Tags',
  icon: 'Symbol',
  color: 'Farbe',
  visibility: 'Sichtbarkeit',
  card_style: 'Stil',
};

export function getChangedFieldLabels(entry: ActivityLogEntry, t: Terminology): string[] {
  if (entry.action !== 'update' || entry.entity_type !== 'bin' || !entry.changes) {
    return [];
  }

  const labels: string[] = [];

  for (const [field, diff] of Object.entries(entry.changes)) {
    if (field === 'location' || field === 'area_id') continue;

    if (field === 'area') {
      labels.push(t.area);
      continue;
    }

    if (field === 'items_added') {
      const n = Array.isArray(diff.new) ? diff.new.length : 0;
      if (n > 0) labels.push(`+${n} ${n === 1 ? 'Gegenstand' : 'Gegenstände'}`);
      continue;
    }

    if (field === 'items_removed') {
      const n = Array.isArray(diff.old) ? (diff.old as unknown[]).length : 0;
      if (n > 0) labels.push(`\u2212${n} ${n === 1 ? 'Gegenstand' : 'Gegenstände'}`);
      continue;
    }

    if (field === 'items_renamed') {
      if (Array.isArray(diff.new)) {
        const n = diff.new.length;
        if (n > 0) labels.push(n === 1 ? 'Gegenstand umbenannt' : `${n} Gegenstände umbenannt`);
      } else {
        labels.push('Gegenstand umbenannt');
      }
      continue;
    }

    if (field === 'items_quantity') {
      labels.push('Menge');
      continue;
    }

    if (field === 'items') continue; // legacy reorder — no chip

    const scalar = SCALAR_LABEL_MAP[field as ScalarField];
    if (scalar) labels.push(scalar);
  }

  return labels;
}
