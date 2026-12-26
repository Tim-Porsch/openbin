import {ArrowUpDown, CircleHelp,
  Copy, FileText, FolderMinus, FolderPen, Hash, Image as ImageIcon, LogIn, LogOut, MapPin, Minus, Package, Palette, PenLine, Pin, PinOff,
  Plus, Tag, Trash2, Undo2,
} from 'lucide-react';
import type { Terminology } from '@/lib/terminology';
import type { CommandAction } from './useCommand';

export function isBinCreatingAction(action: CommandAction): boolean {
  return action.type === 'create_bin' || action.type === 'duplicate_bin';
}

/**
 * Fill in missing `bin_name` (and `target_bin_name` for return_item) on AI
 * command actions using a local bin_id → bin name map. Providers (notably
 * Gemini) sometimes omit these optional fields even though the system prompt
 * and few-shot examples require them — the raw JSON is otherwise shown to the
 * user as `Delete "undefined"`. Pure function: does not mutate input.
 */
export function enrichActionsWithNames(
  actions: CommandAction[],
  binMap: Map<string, { name: string }>,
): CommandAction[] {
  return actions.map((action) => {
    let next = action;
    if ('bin_id' in action && typeof action.bin_id === 'string') {
      const hasName = 'bin_name' in action && typeof (action as { bin_name?: unknown }).bin_name === 'string' && (action as { bin_name: string }).bin_name.length > 0;
      if (!hasName) {
        const name = binMap.get(action.bin_id)?.name;
        if (name) next = { ...action, bin_name: name } as CommandAction;
      }
    }
    if (next.type === 'return_item' && next.target_bin_id && !next.target_bin_name) {
      const target = binMap.get(next.target_bin_id)?.name;
      if (target) next = { ...next, target_bin_name: target };
    }
    return next;
  });
}

/** Read bin_name from action, falling back to a readable placeholder. */
function resolveBinName(action: CommandAction, t: Terminology): string {
  const name = (action as { bin_name?: unknown }).bin_name;
  return typeof name === 'string' && name.length > 0 ? name : `eine ${t.bin}`;
}

export function isDestructiveAction(action: CommandAction): boolean {
  return action.type === 'delete_bin' || action.type === 'remove_items' || action.type === 'remove_tags'
    || action.type === 'delete_area' || action.type === 'unpin_bin';
}

export function getActionIcon(action: CommandAction) {
  switch (action.type) {
    case 'add_items': return Plus;
    case 'remove_items': return Minus;
    case 'modify_item': return FileText;
    case 'set_item_quantity': return Hash;
    case 'create_bin': return Package;
    case 'delete_bin': return Trash2;
    case 'add_tags': return Tag;
    case 'remove_tags': return Tag;
    case 'modify_tag': return Tag;
    case 'set_area': return MapPin;
    case 'set_notes': return FileText;
    case 'set_icon': return ImageIcon;
    case 'set_color': return Palette;
    case 'update_bin': return PenLine;
    case 'restore_bin': return Undo2;
    case 'duplicate_bin': return Copy;
    case 'pin_bin': return Pin;
    case 'unpin_bin': return PinOff;
    case 'rename_area': return FolderPen;
    case 'delete_area': return FolderMinus;
    case 'set_tag_color': return Palette;
    case 'reorder_items': return ArrowUpDown;
    case 'checkout_item': return LogOut;
    case 'return_item': return LogIn;
    default: return CircleHelp;
  }
}

export function describeAction(action: CommandAction, t: Terminology): string {
  const binName = resolveBinName(action, t);
  switch (action.type) {
    case 'add_items':
      return `Füge ${action.items.map((i) => typeof i === 'string' ? i : (i.quantity ? `${i.name} (×${i.quantity})` : i.name)).join(', ')} zu „${binName}“ hinzu`;
    case 'remove_items':
      return `Entferne ${action.items.join(', ')} aus „${binName}“`;
    case 'modify_item':
      return `Benenne „${action.old_item}“ in „${binName}“ in „${action.new_item}“ um`;
    case 'set_item_quantity':
      return action.quantity <= 0
        ? `Entferne „${action.item_name}“ aus „${binName}“`
        : `Setze Menge von „${action.item_name}“ in „${binName}“ auf ${action.quantity}`;
    case 'create_bin': {
      let desc = `Erstelle ${t.bin} „${action.name}“`;
      if (action.area_name) desc += ` in ${t.area} „${action.area_name}“`;
      if (action.items?.length) desc += ` mit ${action.items.length} ${action.items.length === 1 ? 'Gegenstand' : 'Gegenständen'}`;
      return desc;
    }
    case 'delete_bin':
      return `Lösche „${binName}“`;
    case 'add_tags':
      return `Füge ${action.tags.length === 1 ? 'Tag' : 'Tags'} ${action.tags.join(', ')} zu „${binName}“ hinzu`;
    case 'remove_tags':
      return `Entferne ${action.tags.length === 1 ? 'Tag' : 'Tags'} ${action.tags.join(', ')} aus „${binName}“`;
    case 'modify_tag':
      return `Benenne Tag „${action.old_tag}“ auf „${binName}“ in „${action.new_tag}“ um`;
    case 'set_area':
      return `Verschiebe „${binName}“ in ${t.area} „${action.area_name}“`;
    case 'set_notes':
      if (action.mode === 'clear') return `Lösche Notizen von „${binName}“`;
      if (action.mode === 'append') return `Hänge Notizen an „${binName}“ an`;
      return `Setze Notizen für „${binName}“`;
    case 'set_icon':
      return `Setze Icon von „${binName}“ auf ${action.icon}`;
    case 'set_color':
      return `Setze Farbe von „${binName}“ auf ${action.color}`;
    case 'update_bin': {
      const fieldLabels: Record<string, string> = {
        name: 'Name',
        notes: 'Notizen',
        tags: 'Tags',
        area_name: 'Bereich',
        icon: 'Icon',
        color: 'Farbe',
        visibility: 'Sichtbarkeit',
      };
      const fields = ['name', 'notes', 'tags', 'area_name', 'icon', 'color', 'visibility']
        .filter((f) => (action as Record<string, unknown>)[f] !== undefined)
        .map((f) => fieldLabels[f] ?? f);
      return `Aktualisiere „${binName}“: ${fields.join(', ')}`;
    }
    case 'restore_bin':
      return `Stelle „${binName}“ aus dem Papierkorb wieder her`;
    case 'duplicate_bin':
      return action.new_name ? `Dupliziere „${binName}“ als „${action.new_name}“` : `Dupliziere „${binName}“`;
    case 'pin_bin':
      return `„${binName}“ anheften`;
    case 'unpin_bin':
      return `Anheften von „${binName}“ aufheben`;
    case 'rename_area':
      return `Benenne ${t.area} „${action.area_name}“ in „${action.new_name}“ um`;
    case 'delete_area':
      return `Lösche ${t.area} „${action.area_name}“`;
    case 'set_tag_color':
      return `Setze Farbe von Tag „${action.tag}“ auf ${action.color}`;
    case 'reorder_items':
      return `Ordne Gegenstände in „${binName}“ neu an`;
    case 'checkout_item':
      return `Leihe „${action.item_name}“ aus „${binName}“ aus`;
    case 'return_item':
      return action.target_bin_name
        ? `Gib „${action.item_name}“ in „${action.target_bin_name}“ zurück`
        : `Gib „${action.item_name}“ in „${binName}“ zurück`;
    default:
      return `Unbekannte Aktion: ${(action as Record<string, unknown>).type}`;
  }
}
