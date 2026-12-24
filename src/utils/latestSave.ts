/**
 * The queue behind a stepper that saves on every tap: one save runs at a time, and taps made meanwhile
 * are folded into a single next save of the last value asked for.
 */
export interface LatestSaver<T> {
  request: (value: T) => Promise<void>;
  /** Drops what is still waiting (the person did something that overrides it). A running save finishes. */
  cancel: () => void;
}

export function createLatestSaver<T>({
  save,
  same = Object.is,
  onWanted,
}: {
  save: (value: T) => Promise<{ ok: boolean }>;
  same?: (a: T, b: T) => boolean;
  /** The value to show while it is being saved; null once the saved value can be shown. */
  onWanted: (value: T | null) => void;
}): LatestSaver<T> {
  let next: { value: T } | null = null;
  let running = false;

  return {
    async request(value) {
      next = { value };
      onWanted(value);
      if (running) return;
      running = true;
      let saved: { value: T } | null = null;
      try {
        while (next) {
          const target: T = (next as { value: T }).value;
          next = null;
          // Tapped back to what was just saved: nothing is left to do.
          if (saved && same((saved as { value: T }).value, target)) continue;
          const result = await save(target);
          // Refused: what was tapped after it built on a value that does not stand.
          if (result.ok) saved = { value: target };
          else next = null;
        }
      } finally {
        running = false;
        next = null;
        onWanted(null);
      }
    },
    cancel() {
      next = null;
      onWanted(null);
    },
  };
}
