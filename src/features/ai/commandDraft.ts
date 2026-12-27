/**
 * Module-level bridge so list search bars can prefill the existing AI chat composer
 * without prop-drilling through AppLayout (same pattern as commandSelectedBins).
 * Consumed once when CommandInput opens; never triggers sending.
 */
let draft: string | null = null;

export function setCommandDraft(text: string | null | undefined) {
  const trimmed = text?.trim();
  draft = trimmed ? trimmed : null;
}

export function consumeCommandDraft(): string | null {
  const current = draft;
  draft = null;
  return current;
}
