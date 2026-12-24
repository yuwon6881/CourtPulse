import type { SessionRsvp } from '../types';
import { getRsvpGuestCount } from './badmintonLogic';
import { toEpochMs } from './clubTime';
import { OWN_CHANGES_STORAGE_KEY } from './localData';

/**
 * What this person changed from this browser in the last minute. Alerts read it so that nobody is
 * told about their own action: not by the change itself, not by an older copy that is still on its
 * way, and not by the old value coming back when a save fails. Kept in localStorage because another
 * tab sees the same change arrive from the server.
 */
const OWN_CHANGE_TTL_MS = 60_000;
const MAX_CHANGES = 200;

export interface OwnChange {
  kind: 'row' | 'session' | 'request';
  id: string;
  atMs: number;
  /** Rows only: what I turned it into, and exactly what it was before. */
  after?: string;
  before?: string;
}

/** The parts of an RSVP that alerts are about. A row that is not there reads as 'none'. */
const rowState = (row: SessionRsvp | null | undefined): string =>
  row ? `${row.status}|${getRsvpGuestCount(row)}|${row.paidStatus}` : 'none';

const rowVersion = (row: SessionRsvp | null | undefined): string =>
  `${rowState(row)}@${row ? toEpochMs(row.updatedAt) ?? '' : ''}`;

export function readOwnChanges(nowMs: number = Date.now()): OwnChange[] {
  try {
    const raw = localStorage.getItem(OWN_CHANGES_STORAGE_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter(
      (c): c is OwnChange =>
        Boolean(c) &&
        typeof c.id === 'string' &&
        typeof c.atMs === 'number' &&
        Math.abs(nowMs - c.atMs) < OWN_CHANGE_TTL_MS
    );
  } catch {
    return [];
  }
}

function add(changes: OwnChange[], nowMs: number): void {
  if (changes.length === 0) return;
  try {
    localStorage.setItem(
      OWN_CHANGES_STORAGE_KEY,
      JSON.stringify([...readOwnChanges(nowMs), ...changes].slice(-MAX_CHANGES))
    );
  } catch {
    // Without storage there are no alerts to keep quiet either.
  }
}

/** Call it with the rows as they were and as they are about to become (null: removed). */
export function noteOwnRowChanges(
  before: readonly SessionRsvp[],
  after: ReadonlyMap<string, SessionRsvp | null>,
  nowMs: number = Date.now()
): void {
  const byId = new Map(before.map((r) => [r.id, r]));
  const changes: OwnChange[] = [];
  after.forEach((row, id) => {
    const old = byId.get(id);
    if (rowState(old) === rowState(row)) return;
    changes.push({ kind: 'row', id, atMs: nowMs, after: rowState(row), before: rowVersion(old) });
  });
  add(changes, nowMs);
}

export function noteOwnChange(
  kind: 'session' | 'request',
  ids: string | readonly string[],
  nowMs: number = Date.now()
): void {
  const list = typeof ids === 'string' ? [ids] : ids;
  add(list.map((id) => ({ kind, id, atMs: nowMs })), nowMs);
}

export interface OwnChangeIndex {
  /** Is this row (undefined: gone) in the state I gave it, or back in the one it had before? */
  row: (id: string, now: SessionRsvp | undefined) => boolean;
  /** Did I take this row away? */
  removedRow: (id: string) => boolean;
  session: (id: string) => boolean;
  request: (id: string) => boolean;
}

export function indexOwnChanges(changes: readonly OwnChange[]): OwnChangeIndex {
  const rows = new Map<string, OwnChange[]>();
  const sessions = new Set<string>();
  const requests = new Set<string>();
  changes.forEach((c) => {
    if (c.kind === 'session') sessions.add(c.id);
    else if (c.kind === 'request') requests.add(c.id);
    else rows.set(c.id, [...(rows.get(c.id) ?? []), c]);
  });
  return {
    row: (id, now) =>
      (rows.get(id) ?? []).some((c) => c.after === rowState(now) || c.before === rowVersion(now)),
    removedRow: (id) => (rows.get(id) ?? []).some((c) => c.after === 'none'),
    session: (id) => sessions.has(id),
    request: (id) => requests.has(id),
  };
}
