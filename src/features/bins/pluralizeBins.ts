import { DEFAULT_TERMINOLOGY, type Terminology } from '@/lib/terminology';

/** "1 Kiste" / "5 Kisten" — explicit German plural with customizable terminology. */
export function pluralizeBins(count: number, t: Pick<Terminology, 'bin' | 'bins'> = DEFAULT_TERMINOLOGY): string {
  return `${count} ${count === 1 ? t.bin : t.bins}`;
}
