import type { ReactNode } from 'react';

export type PromptTab = 'analysis' | 'command' | 'query' | 'structure' | 'reorganization' | 'tagSuggestion';

const V = ({ children }: { children: string }) => (
  <code className="text-[var(--text-xs)] px-1 py-0.5 rounded bg-[var(--bg-input)]">{children}</code>
);

export const PROMPT_HELP_TEXT: Record<PromptTab, ReactNode> = {
  analysis: <>Vorhandene Tags und benutzerdefinierte Felder werden automatisch in der Nutzernachricht übergeben. Dieser Prompt legt nur die Anweisungen fest.</>,
  command: <>Inventarkontext (Kisten, Gegenstände, Bereiche, Tags, Farben, Icons) wird automatisch übergeben. Dieser Prompt legt nur die Anweisungen fest.</>,
  query: <>Inventarkontext (Kisten, Gegenstände, Bereiche, Tags) wird automatisch übergeben. Dieser Prompt legt nur die Anweisungen fest.</>,
  structure: <>Kistenname und vorhandene Gegenstände werden automatisch angehängt. Dieser Prompt legt die Extraktionsregeln fest.</>,
  reorganization: <>Verfügbare Variablen: <V>{'{max_bins_instruction}'}</V> <V>{'{area_instruction}'}</V> <V>{'{strictness_instruction}'}</V> <V>{'{granularity_instruction}'}</V> <V>{'{duplicates_instruction}'}</V> <V>{'{ambiguous_instruction}'}</V> <V>{'{outliers_instruction}'}</V> <V>{'{items_per_bin_instruction}'}</V> <V>{'{notes_instruction}'}</V>. Vorhandene Tags werden automatisch in der Nutzernachricht übergeben.</>,
  tagSuggestion: <>Steuert KI-Tag-Vorschläge (Tags-Modus auf der Seite „Neu organisieren“). Das Modell sieht das gesamte Tag-Vokabular des Standorts sowie eine Liste von Kisten mit Gegenständen/Bereich/vorhandenen Tags und schlägt eine sauberere Taxonomie und Zuordnungen pro Kiste vor. Verfügbare Variablen: <V>{'{change_level_instruction}'}</V> <V>{'{granularity_instruction}'}</V> <V>{'{tag_count_instruction}'}</V> <V>{'{notes_instruction}'}</V>.</>,
};
