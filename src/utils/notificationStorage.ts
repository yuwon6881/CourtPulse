/** What the alerts remember in this browser, per player. Nothing is read or written until alerts are on. */
import {
  ALLOWED_STORAGE_PREFIX,
  NOTIFIED_KEYS_STORAGE_PREFIX,
  NOTIF_FEED_STORAGE_PREFIX,
  PROMPT_SNOOZE_STORAGE_PREFIX,
  RSVP_SNAPSHOT_STORAGE_PREFIX,
} from './localData';
import type { AppNotificationItem, RsvpSnapshotEntry } from './notificationLogic';

const PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FEED_ITEMS = 40;
/** Only a second line of defence: what was announced is remembered in the baseline itself. */
const MAX_NOTIFIED_KEYS = 1000;

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    if (localStorage.getItem(key) !== value) localStorage.setItem(key, value);
  } catch {
    // Storage is full or blocked: alerts still show, they are just not remembered.
  }
}

function remove(keys: string[]): void {
  try {
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    // ignore
  }
}

export function areAlertsOn(playerId: string): boolean {
  try {
    return localStorage.getItem(`${ALLOWED_STORAGE_PREFIX}${playerId}`) === 'true';
  } catch {
    return false;
  }
}

export function saveAlertsOn(playerId: string, on: boolean): void {
  if (on) write(`${ALLOWED_STORAGE_PREFIX}${playerId}`, 'true');
  else remove([`${ALLOWED_STORAGE_PREFIX}${playerId}`]);
}

export function isPromptSnoozed(playerId: string): boolean {
  const until = Number(readJson(`${PROMPT_SNOOZE_STORAGE_PREFIX}${playerId}`));
  return Number.isFinite(until) && until > Date.now();
}

/** "Not now" asks again in a week; someone who turned alerts off is not asked again. */
export function snoozePrompt(playerId: string, forGood = false): void {
  const until = Date.now() + (forGood ? 520 : 1) * PROMPT_SNOOZE_MS;
  write(`${PROMPT_SNOOZE_STORAGE_PREFIX}${playerId}`, String(until));
}

/** Everything but the choice itself, so alerts from before they were turned off never reappear. */
export function clearAlertStorage(playerId: string): void {
  remove([
    `${NOTIFIED_KEYS_STORAGE_PREFIX}${playerId}`,
    `${NOTIF_FEED_STORAGE_PREFIX}${playerId}`,
    `${RSVP_SNAPSHOT_STORAGE_PREFIX}${playerId}`,
    `courtpulse_notified_keys_v1_${playerId}`,
    `courtpulse_notif_feed_v1_${playerId}`,
    `courtpulse_rsvp_snapshot_v1_${playerId}`,
  ]);
}

export function loadNotifiedKeys(playerId: string): Set<string> {
  const list = areAlertsOn(playerId) ? readJson(`${NOTIFIED_KEYS_STORAGE_PREFIX}${playerId}`) : null;
  return new Set(Array.isArray(list) ? (list as string[]) : []);
}

export function saveNotifiedKeys(playerId: string, keys: ReadonlySet<string>): void {
  if (!areAlertsOn(playerId)) return;
  write(
    `${NOTIFIED_KEYS_STORAGE_PREFIX}${playerId}`,
    JSON.stringify(Array.from(keys).slice(-MAX_NOTIFIED_KEYS))
  );
}

export function loadFeed(playerId: string): AppNotificationItem[] {
  const list = areAlertsOn(playerId) ? readJson(`${NOTIF_FEED_STORAGE_PREFIX}${playerId}`) : null;
  return Array.isArray(list) ? (list as AppNotificationItem[]) : [];
}

export function saveFeed(playerId: string, items: readonly AppNotificationItem[]): void {
  if (!areAlertsOn(playerId)) return;
  write(`${NOTIF_FEED_STORAGE_PREFIX}${playerId}`, JSON.stringify(items.slice(0, MAX_FEED_ITEMS)));
}

export function loadBaseline(playerId: string): Record<string, RsvpSnapshotEntry> | null {
  const value = areAlertsOn(playerId) ? readJson(`${RSVP_SNAPSHOT_STORAGE_PREFIX}${playerId}`) : null;
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, RsvpSnapshotEntry>)
    : null;
}

export function saveBaseline(playerId: string, baseline: Record<string, RsvpSnapshotEntry>): void {
  if (!areAlertsOn(playerId)) return;
  write(`${RSVP_SNAPSHOT_STORAGE_PREFIX}${playerId}`, JSON.stringify(baseline));
}
