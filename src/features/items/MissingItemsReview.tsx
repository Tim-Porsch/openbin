import { Link, useLocation } from 'react-router-dom';
import { Highlight } from '@/components/ui/highlight';
import { FoundItemButton } from '@/features/bins/FoundItemButton';
import { InventoryStatus } from '@/features/bins/InventoryStatus';
import { flatCard } from '@/lib/utils';
import type { ItemEntry } from './useItems';

export function MissingItemsReview({ items, query, canWrite }: {
  items: ItemEntry[];
  query: string;
  canWrite: boolean;
}) {
  const location = useLocation();
  const backPath = location.pathname + location.search;
  const groups = new Map<string, ItemEntry[]>();
  for (const item of items) {
    const group = groups.get(item.bin_id);
    if (group) group.push(item);
    else groups.set(item.bin_id, [item]);
  }

  return (
    <div className="space-y-3">
      {Array.from(groups, ([id, entries]) => {
        const bin = entries[0];
        const locator = [bin.area_name, bin.bin_short_code].filter(Boolean).join(' · ');
        return (
          <section key={id} className={flatCard}>
            <h2 className="break-words px-4 py-3 font-semibold">
              <Link to={`/bin/${id}`} state={{ backPath, backLabel: 'Gegenstände' }} className="hover:underline">
                <Highlight text={bin.bin_name} query={query} />
              </Link>
              {locator && <span className="block text-sm font-normal text-[var(--text-secondary)]">{locator}</span>}
            </h2>
            {entries.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-3">
                <Link
                  to={`/bin/${id}`}
                  state={{ backPath, backLabel: 'Gegenstände', searchQuery: item.name }}
                  className="min-w-0 break-words text-sm"
                >
                  <Highlight text={item.name} query={query} />
                  {item.quantity != null && ` × ${item.quantity}`}
                  <InventoryStatus evidence={item} dateOnly />
                </Link>
                {canWrite && <FoundItemButton binId={id} item={item} />}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
