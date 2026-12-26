export function formatApplyDescription(
  counts: { kept: number; deleted: number; created: number },
  binWord: string,
  binsWord: string,
): string {
  const word = (n: number) => (n === 1 ? binWord : binsWord);
  const parts: string[] = [];
  if (counts.kept > 0) parts.push(`${counts.kept} vorhandene ${word(counts.kept)} aktualisieren`);
  if (counts.deleted > 0) parts.push(`${counts.deleted} ${word(counts.deleted)} löschen`);
  if (counts.created > 0) parts.push(`${counts.created} neue ${word(counts.created)} erstellen`);
  if (parts.length === 0) return 'Dies wendet die Neuorganisation an.';
  if (parts.length === 1) return `Dies wird ${parts[0]}.`;
  if (parts.length === 2) return `Dies wird ${parts[0]} und ${parts[1]}.`;
  return `Dies wird ${parts[0]}, ${parts[1]} und ${parts[2]}.`;
}
