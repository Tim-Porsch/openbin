import { useMemo } from 'react';
import { useTerminology } from '@/lib/terminology';
import { categoryHeader, cn, flatCard } from '@/lib/utils';

interface EmptyConversationStateProps {
  isScoped: boolean;
  onPickExample: (text: string) => void;
}

export function EmptyConversationState({ isScoped, onPickExample }: EmptyConversationStateProps) {
  const t = useTerminology();

  const examples = useMemo(
    () =>
      isScoped
        ? [
            'Vergib automatisch Tags basierend auf dem Inhalt',
            'Was haben diese gemeinsam?',
            `Verschiebe alle in den ${t.area} „Garage“`,
            'Schlage bessere Namen für diese vor',
            'Welche davon enthalten Elektronik?',
          ]
        : [
            'Wo ist der Akkuschrauber?',
            `Was ist in der ${t.bin} „Campingausrüstung“?`,
            `Welche ${t.bins} haben Batterien?`,
            `Füge der ${t.bin} „Autozubehör“ Spanngummis hinzu`,
            `Erstelle eine ${t.bin} namens „Pool-Spielzeug“ in „Garage“`,
            `Dupliziere die ${t.bin} „Elektrowerkzeuge“`,
            "Was ist in meinem Papierkorb?",
          ],
    [isScoped, t],
  );

  return (
    <div className="pt-6 pb-4 space-y-4 animate-fade-in">
      <p className={categoryHeader}>Probiere es aus</p>
      <div className="space-y-1.5">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onPickExample(example)}
            className={cn(
              flatCard,
              'block w-full text-left px-3 py-2 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-active)] transition-colors rounded-[var(--radius-sm)] [overflow-wrap:anywhere]',
            )}
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}
