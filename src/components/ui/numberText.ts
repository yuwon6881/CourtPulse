/** What a number field's text stands for. Empty or half-typed text counts as 0. */
export function numberFromText(text: string, integer: boolean): number {
  return (integer ? parseInt(text, 10) : parseFloat(text)) || 0;
}

/**
 * The text to show: what is being typed, as long as it still stands for the value. A preset that sets
 * another value wins over it.
 */
export function shownNumberText(typed: string | null, value: number, integer: boolean): string {
  return typed !== null && numberFromText(typed, integer) === value ? typed : String(value);
}

/** For an optional field with a usual value: only an empty field falls back to it, a typed 0 stays 0. */
export function numberOr(text: string, fallback: number): number {
  const n = Number(text);
  return text.trim() === '' || Number.isNaN(n) ? fallback : n;
}
