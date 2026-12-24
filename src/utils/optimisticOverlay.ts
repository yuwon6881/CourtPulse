/**
 * Keeps an optimistic change on screen until the server has caught up with it.
 *
 * A live listener replaces the whole list each time any document in it changes. An action that saves
 * several documents one after another (confirming six payments, finalizing a split) therefore gets a list
 * back after the first save in which the other five still look untouched: they would pop back on screen and
 * leave again, once per save. The overlay holds the values the action promised, lays them over every list
 * the listener delivers, and lets go of each one once the server's copy shows it (or the action failed).
 */
export interface OverlayHold<T> {
  /**
   * The action finished. `finals` are the documents it changed, as written: each keeps showing until the
   * server's copy matches. Every other id (failed, or needing no change) shows the server's value again.
   */
  settle: (finals?: ReadonlyMap<string, T>) => void;
}

interface HeldValue<T> {
  ticket: number;
  /** null: the action removed it. */
  value: T | null;
  /** The action added it, so it is shown although the server does not list it yet. */
  added: boolean;
  /** Set once saved: the hold ends when the server's copy matches it. */
  final?: T;
  /** The server's copy when the action began. */
  base: T | undefined;
  /** Waited long enough: any newer copy from the server ends the hold, whether it matches or not. */
  expired?: boolean;
}

export interface OptimisticOverlay<T> {
  /** The listener delivered a new list: returns it with the held values laid over. */
  receive: (items: T[]) => T[];
  /** The last delivered list with the held values laid over. */
  current: () => T[];
  /** Holds these values until the returned hold is settled. */
  hold: (values: ReadonlyMap<string, T | null>) => OverlayHold<T>;
  /** Forgets everything (signed out, or the list now belongs to another account). */
  clear: () => void;
}

export interface OverlayOptions<T> {
  idOf: (item: T) => string;
  /** Whether the server's copy already shows what the action wrote. */
  matches: (serverItem: T, final: T) => boolean;
  /**
   * When the server's copy was written, if known. Tells a copy someone has changed since from the old one
   * a listener on a bad connection still holds.
   */
  versionOf?: (item: T) => number | null | undefined;
  /** Called whenever the visible list changed for a reason other than `receive`. */
  onChange: (items: T[]) => void;
  /**
   * How long a saved value waits for the server's copy to match before any newer copy will do: someone
   * else changed the document straight after, and theirs is the right one to show. The copy from before
   * the save never comes back: a saved top-up that vanished again would be entered twice.
   */
  settleMs?: number;
  schedule?: (run: () => void, ms: number) => void;
}

export function createOptimisticOverlay<T>({
  idOf,
  matches,
  versionOf = () => undefined,
  onChange,
  settleMs = 5000,
  schedule = (run, ms) => {
    setTimeout(run, ms);
  },
}: OverlayOptions<T>): OptimisticOverlay<T> {
  let server: T[] = [];
  /** Newest last: two actions may touch the same document, and the later one is what the person sees. */
  let held = new Map<string, HeldValue<T>[]>();
  let nextTicket = 1;

  const drop = (id: string, ticket: number) => {
    const left = (held.get(id) ?? []).filter((h) => h.ticket !== ticket);
    if (left.length > 0) held.set(id, left);
    else held.delete(id);
  };

  /** Ends the holds the server's list has caught up with. */
  const releaseCaughtUp = () => {
    if (held.size === 0) return;
    for (const item of server) {
      const id = idOf(item);
      const holds = held.get(id);
      const newest = holds?.[holds.length - 1];
      // An older hold never outlives the newer one that covers it.
      if (newest?.final !== undefined && matches(item, newest.final)) held.delete(id);
    }
  };

  const isNewer = (now: T | undefined, base: T | undefined): boolean => {
    if (now === undefined || base === undefined) return now !== base;
    const [a, b] = [versionOf(now), versionOf(base)];
    return a != null && b != null ? a !== b : !matches(now, base);
  };

  /** Ends the holds that waited long enough and whose document has changed since. */
  const releaseExpired = (): boolean => {
    let released = false;
    held.forEach((holds, id) => {
      if (!holds.some((h) => h.expired)) return;
      const now = server.find((item) => idOf(item) === id);
      holds
        .filter((h) => h.expired && isNewer(now, h.base))
        .forEach((h) => {
          drop(id, h.ticket);
          released = true;
        });
    });
    return released;
  };

  const project = (): T[] => {
    if (held.size === 0) return server;
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of server) {
      const id = idOf(item);
      seen.add(id);
      const holds = held.get(id);
      const shown = holds ? holds[holds.length - 1].value : item;
      if (shown !== null) out.push(shown);
    }
    held.forEach((holds, id) => {
      const newest = holds[holds.length - 1];
      if (!seen.has(id) && newest.added && newest.value !== null) out.push(newest.value);
    });
    return out;
  };

  return {
    receive(items) {
      server = items;
      releaseCaughtUp();
      releaseExpired();
      return project();
    },
    current: project,
    hold(values) {
      const ticket = nextTicket;
      nextTicket += 1;
      const known = new Map(server.map((item) => [idOf(item), item]));
      const ids = Array.from(values.keys());
      values.forEach((value, id) => {
        const holds = held.get(id) ?? [];
        const added = !known.has(id) || holds.some((h) => h.added);
        held.set(id, [...holds, { ticket, value, added, base: known.get(id) }]);
      });
      onChange(project());

      let done = false;
      const settle = (finals?: ReadonlyMap<string, T>) => {
        if (done) return;
        done = true;
        const waiting: HeldValue<T>[] = [];
        let changed = false;
        for (const id of ids) {
          const final = finals?.get(id);
          const own = held.get(id)?.find((h) => h.ticket === ticket);
          // Forgotten in the meantime: this list now belongs to another account.
          if (!own) continue;
          changed = true;
          if (final === undefined) {
            drop(id, ticket);
            continue;
          }
          own.value = final;
          own.final = final;
          waiting.push(own);
        }
        if (!changed) return;
        releaseCaughtUp();
        onChange(project());
        if (waiting.length > 0) {
          schedule(() => {
            waiting.forEach((h) => {
              h.expired = true;
            });
            if (releaseExpired()) onChange(project());
          }, settleMs);
        }
      };
      return { settle };
    },
    clear() {
      server = [];
      held = new Map();
    },
  };
}
