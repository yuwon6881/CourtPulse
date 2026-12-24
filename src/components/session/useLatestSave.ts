import { useRef, useState } from 'react';
import { createLatestSaver, type LatestSaver } from '../../utils/latestSave';

interface LatestSave<T> extends LatestSaver<T> {
  /** The value asked for while it is being saved; null once the saved value can be shown. */
  wanted: T | null;
}

/** For a stepper that saves on every tap: the figure follows the finger at once (see latestSave.ts). */
export function useLatestSave<T>(
  save: (value: T) => Promise<{ ok: boolean }>,
  same?: (a: T, b: T) => boolean
): LatestSave<T> {
  const [wanted, setWanted] = useState<T | null>(null);
  const latest = useRef(save);
  latest.current = save;
  const [saver] = useState(() =>
    createLatestSaver<T>({ save: (value) => latest.current(value), same, onWanted: setWanted })
  );
  return { wanted, request: saver.request, cancel: saver.cancel };
}
