import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Club, ClubJoinRequest, Player, PlayerBenefitWallet, Session, SessionRsvp } from '../../types';
import {
  evaluateClubAndSessionNotifications,
  markNotificationRead,
  mergeNotificationsIntoFeed,
  mergeNotificationsIntoToasts,
  pruneNotificationFeed,
  type AppNotificationItem,
  type QueuedNotification,
} from '../../utils/notificationLogic';
import {
  areAlertsOn,
  clearAlertStorage,
  loadBaseline,
  loadFeed,
  loadNotifiedKeys,
  saveAlertsOn,
  saveBaseline,
  saveFeed,
  saveNotifiedKeys,
  snoozePrompt,
} from '../../utils/notificationStorage';
import { ALLOWED_STORAGE_PREFIX, NOTIF_FEED_STORAGE_PREFIX } from '../../utils/localData';
import { readOwnChanges } from '../../utils/ownChanges';
import {
  getSystemPermission,
  prepareSystemNotifications,
  requestSystemPermission,
  showSystemNotification,
  type SystemPermission,
} from '../../utils/systemNotifications';
import { describeNotificationBody } from './notificationText';

const TOAST_AUTO_DISMISS_MS = 4000;
const MAX_TOASTS = 4;
/** One action arrives as several snapshots. Look once they stop, so nobody hears about half of it. */
const QUIET_MS = 1200;
/** A tab in the background waits a little longer: the one being looked at should show the alert. */
const QUIET_HIDDEN_MS = 2500;
/** ...but do look eventually while a busy evening keeps the snapshots coming. */
const MAX_WAIT_MS = 10_000;
/** More system notifications than this at once become one. */
const MAX_SYSTEM_ALERTS = 3;

export interface NotificationSource {
  /** False until the clubs, sessions and RSVPs have all been confirmed by the server for this account. */
  dataReady: boolean;
  activePlayer: Player;
  /** The signed-in account; empty in the demo. */
  authUid?: string;
  clubs: Club[];
  sessions: Session[];
  rsvps: SessionRsvp[];
  joinRequests: ClubJoinRequest[];
  /** The signed-in player's club wallets, and whether the server has answered for them. */
  wallets?: Record<string, PlayerBenefitWallet>;
  walletsReady?: boolean;
  canManageClubById: (clubId: string) => boolean;
}

/** Tabs share what was announced, so only one of them may look at a time. */
function oneTabAtATime(work: () => void): void {
  if (!navigator.locks) {
    work();
    return;
  }
  navigator.locks.request('courtpulse-alerts', work).catch((err) => console.warn('Alerts failed', err));
}

/** Everything behind the bell: when to look for news, what is in the list, and what pops up. */
export function useNotificationCenter(source: NotificationSource) {
  const playerId = source.activePlayer.id;
  const [choiceVersion, setChoiceVersion] = useState(0);
  // Derived during render, so switching accounts never shows the previous player's choice.
  const isOn = useMemo(() => areAlertsOn(playerId), [playerId, choiceVersion]);
  const [permission, setPermission] = useState<SystemPermission>(getSystemPermission);
  const [feed, setFeed] = useState<AppNotificationItem[]>(() => loadFeed(playerId));
  const [toasts, setToasts] = useState<AppNotificationItem[]>([]);

  const latest = useRef(source);
  latest.current = source;
  const toastsRef = useRef(toasts);
  toastsRef.current = toasts;
  const toastTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // --- Toasts ---
  const pauseToast = useCallback((id: string) => {
    clearTimeout(toastTimers.current.get(id));
    toastTimers.current.delete(id);
  }, []);
  const dismissToast = useCallback(
    (id: string) => {
      pauseToast(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    },
    [pauseToast]
  );
  const resumeToast = useCallback(
    (id: string) => {
      clearTimeout(toastTimers.current.get(id));
      toastTimers.current.set(id, setTimeout(() => dismissToast(id), TOAST_AUTO_DISMISS_MS));
    },
    [dismissToast]
  );
  const dismissAllToasts = useCallback(() => {
    toastTimers.current.forEach((timer) => clearTimeout(timer));
    toastTimers.current.clear();
    setToasts([]);
  }, []);
  useEffect(() => {
    const timers = toastTimers.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  // A different player, or alerts switched on or off
  useEffect(() => {
    dismissAllToasts();
    if (!areAlertsOn(playerId)) clearAlertStorage(playerId);
    else void prepareSystemNotifications();
    setFeed(loadFeed(playerId));
  }, [playerId, isOn, dismissAllToasts]);

  // Another tab read, cleared or added an alert, or changed the choice
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === `${NOTIF_FEED_STORAGE_PREFIX}${playerId}`) setFeed(loadFeed(playerId));
      if (event.key === `${ALLOWED_STORAGE_PREFIX}${playerId}`) setChoiceVersion((v) => v + 1);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [playerId]);

  const announce = useCallback(
    (player: string, queued: QueuedNotification[], keys: Set<string>) => {
      const now = Date.now();
      const items = queued
        .filter((item) => !keys.has(item.dedupKey))
        .map(
          (item, index): AppNotificationItem => ({
            ...item,
            id: `notif_${now}_${index}_${Math.random().toString(36).slice(2, 7)}`,
            // The real time of the event when known, never in the future
            createdAtMs: item.occurredAtMs ? Math.min(item.occurredAtMs, now) : now + index,
            noticedAtMs: now,
            read: false,
          })
        );
      if (items.length === 0) return;
      items.forEach((item) => keys.add(item.dedupKey));
      saveNotifiedKeys(player, keys);

      // Built oldest first; the bell and the toasts show the newest first.
      const newestFirst = [...items].reverse();
      const nextFeed = mergeNotificationsIntoFeed(loadFeed(player), newestFirst);
      saveFeed(player, nextFeed);
      setFeed(nextFeed);

      const { nextToasts, activeIdsToSchedule } = mergeNotificationsIntoToasts(
        toastsRef.current,
        newestFirst,
        MAX_TOASTS
      );
      toastsRef.current = nextToasts;
      setToasts(nextToasts);
      activeIdsToSchedule.forEach(resumeToast);

      if (items.length > MAX_SYSTEM_ALERTS) {
        void showSystemNotification({
          title: `${items.length} new alerts`,
          body: items.slice(0, 3).map((item) => item.title).join('\n'),
          tag: 'courtpulse-summary',
          target: { clubId: '', sessionId: '' },
        });
        return;
      }
      items.forEach((item) => {
        // Say what the bell says: a payment confirmed right after another reads "2 sessions" there.
        const shown = (item.replaceKey && nextFeed.find((n) => n.replaceKey === item.replaceKey)) || item;
        void showSystemNotification({
          title: shown.title,
          body: describeNotificationBody(shown.body, undefined),
          tag: shown.replaceKey || shown.dedupKey,
          target: {
            clubId: shown.clubId,
            sessionId: shown.sessionId,
            openPayment: shown.openPaymentOnClick,
            opensClub: shown.opensClub,
          },
        });
      });
    },
    [resumeToast]
  );

  // --- Looking for news ---
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const waitingSince = useRef<number | null>(null);
  const stopWaiting = useCallback(() => {
    clearTimeout(timer.current);
    waitingSince.current = null;
  }, []);

  const look = useCallback(() => {
    stopWaiting();
    const player = latest.current.activePlayer.id;
    oneTabAtATime(() => {
      const now = latest.current;
      // The lock may have been waited for: the account or the choice can have changed meanwhile.
      if (!now.dataReady || now.activePlayer.id !== player || !areAlertsOn(player)) return;
      const stored = loadFeed(player);
      const tidy = pruneNotificationFeed(stored, { ...now, activePlayerId: player });
      if (tidy !== stored) {
        saveFeed(player, tidy);
        setFeed(tidy);
      }
      const result = evaluateClubAndSessionNotifications({
        ...now,
        ownChanges: readOwnChanges(),
        prevSnapshot: loadBaseline(player),
        notifiedKeys: loadNotifiedKeys(player),
      });
      saveBaseline(player, result.nextSnapshot);
      if (result.keysMutated) saveNotifiedKeys(player, result.notifiedKeys);
      announce(player, result.pendingToQueue, result.notifiedKeys);
      if (result.recheckInMs !== undefined && waitingSince.current === null) {
        clearTimeout(timer.current);
        timer.current = setTimeout(look, result.recheckInMs);
      }
    });
  }, [announce, stopWaiting]);

  const { dataReady, activePlayer, clubs, sessions, rsvps, joinRequests, wallets, walletsReady } = source;
  useEffect(() => {
    if (!dataReady || !isOn) {
      stopWaiting();
      return;
    }
    const now = Date.now();
    waitingSince.current ??= now;
    const quiet = document.visibilityState === 'hidden' ? QUIET_HIDDEN_MS : QUIET_MS;
    clearTimeout(timer.current);
    timer.current = setTimeout(look, Math.max(0, Math.min(quiet, waitingSince.current + MAX_WAIT_MS - now)));
  }, [dataReady, isOn, activePlayer, clubs, sessions, rsvps, joinRequests, wallets, walletsReady, look, stopWaiting]);
  useEffect(() => stopWaiting, [playerId, stopWaiting]);

  // --- What the person does with them ---
  const updateFeed = useCallback(
    (change: (items: AppNotificationItem[]) => AppNotificationItem[]) => {
      const next = change(loadFeed(playerId));
      saveFeed(playerId, next);
      setFeed(next);
    },
    [playerId]
  );

  const askSystemPermission = () =>
    requestSystemPermission(() => {
      setPermission(getSystemPermission());
      void prepareSystemNotifications();
    });

  return {
    isOn,
    permission,
    feed,
    toasts,
    unreadCount: isOn ? feed.filter((item) => !item.read).length : 0,
    pauseToast,
    resumeToast,
    dismissToast,
    dismissAllToasts,
    askSystemPermission,
    turnOn: () => {
      // Alerts inside the app start at once; the browser's own question may never be answered.
      saveAlertsOn(playerId, true);
      setChoiceVersion((v) => v + 1);
      askSystemPermission();
    },
    turnOff: () => {
      saveAlertsOn(playerId, false);
      snoozePrompt(playerId, true);
      setChoiceVersion((v) => v + 1);
    },
    markRead: (item: AppNotificationItem) => {
      dismissToast(item.id);
      updateFeed((items) => markNotificationRead(items, item));
    },
    markAllRead: () =>
      updateFeed((items) => items.map((item) => (item.read ? item : { ...item, read: true }))),
    dismiss: (id: string) => {
      dismissToast(id);
      updateFeed((items) => items.filter((item) => item.id !== id));
    },
    clearAll: () => {
      dismissAllToasts();
      updateFeed(() => []);
    },
  };
}
