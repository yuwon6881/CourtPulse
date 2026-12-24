import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Club, Player, PlayerBenefitWallet, Session, SessionRsvp } from '../types';
import {
  AppNotificationItem,
  ClubActivityNotificationEvent,
  evaluateClubAndSessionNotifications,
  mergeNotificationsIntoFeed,
  mergeNotificationsIntoToasts,
  NotificationCategory,
  pruneNotificationFeed,
  RsvpSnapshotEntry,
} from '../utils/notificationLogic';
import { anchorPanelBelow } from '../utils/popoverPosition';
import { NotificationPrompt } from './notifications/NotificationPrompt';
import { NotificationsPanel } from './notifications/NotificationsPanel';
import { NotificationToast } from './notifications/NotificationToast';
import { useIsPhone } from './notifications/useIsPhone';
import { Dialog } from './ui/Dialog';
import { EASE_OUT } from './ui/motion';

/** 24rem: the widest the notifications panel gets (it shrinks on a phone). */
const BELL_PANEL_MAX_WIDTH_PX = 384;

export type {
  AppNotificationItem,
  ClubActivityNotificationEvent,
  NotificationCategory,
};

import {
  ACTIVITY_EVENTS_STORAGE_KEY,
  ALLOWED_STORAGE_PREFIX,
  NOTIFIED_KEYS_STORAGE_PREFIX,
  NOTIF_FEED_STORAGE_PREFIX,
  RSVP_SNAPSHOT_STORAGE_PREFIX,
  PROMPT_SNOOZE_STORAGE_PREFIX,
} from '../utils/localData';

export {
  ACTIVITY_EVENTS_STORAGE_KEY,
  ALLOWED_STORAGE_PREFIX,
  NOTIFIED_KEYS_STORAGE_PREFIX,
  NOTIF_FEED_STORAGE_PREFIX,
  RSVP_SNAPSHOT_STORAGE_PREFIX,
  PROMPT_SNOOZE_STORAGE_PREFIX,
};

// Auto-dismiss pop-up notification toasts after 4 seconds
const TOAST_AUTO_DISMISS_MS = 4000;

// Activity events older than 5 minutes are discarded to prevent backlog replays when notifications are enabled
const MAX_ACTIVITY_EVENT_AGE_MS = 5 * 60 * 1000;
const PROMPT_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

function isPromptSnoozed(playerId: string): boolean {
  try {
    const raw = localStorage.getItem(`${PROMPT_SNOOZE_STORAGE_PREFIX}${playerId}`);
    const until = raw ? Number(raw) : 0;
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function snoozePrompt(playerId: string): void {
  try {
    localStorage.setItem(
      `${PROMPT_SNOOZE_STORAGE_PREFIX}${playerId}`,
      String(Date.now() + PROMPT_SNOOZE_MS)
    );
  } catch {
    // ignore
  }
}

export function emitClubActivityNotificationEvent(
  event: Omit<ClubActivityNotificationEvent, 'id' | 'createdAtMs'>
): void {
  try {
    const raw = localStorage.getItem(ACTIVITY_EVENTS_STORAGE_KEY);
    const list: ClubActivityNotificationEvent[] = raw ? JSON.parse(raw) : [];
    const cutoff = Date.now() - MAX_ACTIVITY_EVENT_AGE_MS;
    const nextEvent: ClubActivityNotificationEvent = {
      ...event,
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      createdAtMs: Date.now(),
    };
    const updated = [
      ...list.filter(
        (e) => e && typeof e.createdAtMs === 'number' && e.createdAtMs >= cutoff
      ),
      nextEvent,
    ].slice(-100);
    localStorage.setItem(ACTIVITY_EVENTS_STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('courtpulse-club-activity'));
  } catch {
    // ignore storage errors
  }
}

function loadActivityEvents(): ClubActivityNotificationEvent[] {
  try {
    const raw = localStorage.getItem(ACTIVITY_EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - MAX_ACTIVITY_EVENT_AGE_MS;
    const fresh = parsed.filter(
      (ev) => ev && typeof ev.createdAtMs === 'number' && ev.createdAtMs >= cutoff
    );
    if (fresh.length !== parsed.length) {
      try {
        localStorage.setItem(ACTIVITY_EVENTS_STORAGE_KEY, JSON.stringify(fresh));
      } catch {
        // ignore
      }
    }
    return fresh;
  } catch {
    return [];
  }
}

function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function hasUserAllowedNotifications(playerId: string): boolean {
  try {
    return localStorage.getItem(`${ALLOWED_STORAGE_PREFIX}${playerId}`) === 'true';
  } catch {
    return false;
  }
}

function saveUserAllowedNotifications(playerId: string, allowed: boolean): void {
  try {
    if (allowed) {
      localStorage.setItem(`${ALLOWED_STORAGE_PREFIX}${playerId}`, 'true');
    } else {
      localStorage.removeItem(`${ALLOWED_STORAGE_PREFIX}${playerId}`);
    }
  } catch {
    // ignore
  }
}

function clearDisallowedPlayerNotificationStorage(playerId: string): void {
  try {
    localStorage.removeItem(`${NOTIFIED_KEYS_STORAGE_PREFIX}${playerId}`);
    localStorage.removeItem(`${NOTIF_FEED_STORAGE_PREFIX}${playerId}`);
    localStorage.removeItem(`${RSVP_SNAPSHOT_STORAGE_PREFIX}${playerId}`);
    // Also clean up any legacy v1 keys so old unallowed notifications never appear
    localStorage.removeItem(`courtpulse_notified_keys_v1_${playerId}`);
    localStorage.removeItem(`courtpulse_notif_feed_v1_${playerId}`);
    localStorage.removeItem(`courtpulse_rsvp_snapshot_v1_${playerId}`);
  } catch {
    // ignore
  }
}

function loadNotifiedKeys(playerId: string): Set<string> {
  if (!hasUserAllowedNotifications(playerId)) return new Set();
  try {
    const raw = localStorage.getItem(`${NOTIFIED_KEYS_STORAGE_PREFIX}${playerId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedKeys(playerId: string, keys: Set<string>): void {
  if (!hasUserAllowedNotifications(playerId)) return;
  try {
    const arr = Array.from(keys).slice(-400);
    localStorage.setItem(
      `${NOTIFIED_KEYS_STORAGE_PREFIX}${playerId}`,
      JSON.stringify(arr)
    );
  } catch {
    // ignore
  }
}

function loadStoredFeed(playerId: string): AppNotificationItem[] {
  if (!hasUserAllowedNotifications(playerId)) return [];
  try {
    const raw = localStorage.getItem(`${NOTIF_FEED_STORAGE_PREFIX}${playerId}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveStoredFeed(playerId: string, items: AppNotificationItem[]): void {
  if (!hasUserAllowedNotifications(playerId)) return;
  try {
    localStorage.setItem(
      `${NOTIF_FEED_STORAGE_PREFIX}${playerId}`,
      JSON.stringify(items.slice(0, 40))
    );
  } catch {
    // ignore
  }
}

function loadRsvpSnapshot(playerId: string): Record<string, RsvpSnapshotEntry> | null {
  if (!hasUserAllowedNotifications(playerId)) return null;
  try {
    const raw = localStorage.getItem(`${RSVP_SNAPSHOT_STORAGE_PREFIX}${playerId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function saveRsvpSnapshot(
  playerId: string,
  snapshot: Record<string, RsvpSnapshotEntry>
): void {
  if (!hasUserAllowedNotifications(playerId)) return;
  try {
    localStorage.setItem(
      `${RSVP_SNAPSHOT_STORAGE_PREFIX}${playerId}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // ignore
  }
}

function fireBrowserSystemNotification(title: string, body: string, tag: string): void {
  if (!isBrowserNotificationSupported()) return;
  try {
    if (Notification.permission === 'granted') {
      const nativeNotif = new Notification(title, {
        body,
        tag,
        icon: '/icon-192.png',
      });
      setTimeout(() => {
        try {
          nativeNotif.close();
        } catch {
          // ignore
        }
      }, TOAST_AUTO_DISMISS_MS);
    }
  } catch {
    // Fallback handled by in-app toast banner
  }
}

interface BrowserNotificationManagerProps {
  // False until sessions and rsvps have been confirmed by the server for this account.
  dataReady: boolean;
  activePlayer: Player;
  clubs: Club[];
  sessions: Session[];
  rsvps: SessionRsvp[];
  /** The signed-in player's club wallets, and whether the server has answered for them. */
  wallets?: Record<string, PlayerBenefitWallet>;
  walletsReady?: boolean;
  canManageClubById: (clubId: string) => boolean;
  onOpenSessionDetail: (sessionId: string, openPayInfo?: boolean) => void;
  /** Another dialog is asking for something: the alerts question waits its turn. */
  holdPrompt?: boolean;
}

export const BrowserNotificationManager: React.FC<BrowserNotificationManagerProps> = ({
  dataReady,
  activePlayer,
  clubs,
  sessions,
  rsvps,
  wallets,
  walletsReady = false,
  canManageClubById,
  onOpenSessionDetail,
  holdPrompt = false,
}) => {
  const isPhone = useIsPhone();
  const [allowedVersion, setAllowedVersion] = useState<number>(0);

  // Synchronously derived for the current activePlayer so switching accounts NEVER leaks
  // the previous player's allowed state for even a single render cycle.
  const isAllowed = useMemo(
    () => hasUserAllowedNotifications(activePlayer.id),
    [activePlayer.id, allowedVersion]
  );

  const [dismissedPromptForPlayerId, setDismissedPromptForPlayerId] = useState<
    string | null
  >(null);
  const [bellMenuOpen, setBellMenuOpen] = useState<boolean>(false);
  const [bellAnchorRect, setBellAnchorRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [feed, setFeed] = useState<AppNotificationItem[]>(() =>
    loadStoredFeed(activePlayer.id)
  );
  const [activeToasts, setActiveToasts] = useState<AppNotificationItem[]>([]);
  const activeToastsRef = useRef<AppNotificationItem[]>([]);
  activeToastsRef.current = activeToasts;
  const [activityTick, setActivityTick] = useState<number>(0);

  const bellButtonRef = useRef<HTMLButtonElement | null>(null);
  const notifiedKeysRef = useRef<Set<string>>(loadNotifiedKeys(activePlayer.id));
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const canManageClubByIdRef = useRef(canManageClubById);
  canManageClubByIdRef.current = canManageClubById;

  // Clear all active toast timers on unmount
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  // Sync player-scoped state when switching accounts/personas or permission state
  useEffect(() => {
    toastTimersRef.current.forEach((timer) => clearTimeout(timer));
    toastTimersRef.current.clear();
    setActiveToasts([]);
    setBellMenuOpen(false);

    if (!hasUserAllowedNotifications(activePlayer.id)) {
      clearDisallowedPlayerNotificationStorage(activePlayer.id);
      notifiedKeysRef.current = new Set();
      setFeed([]);
      return;
    }

    notifiedKeysRef.current = loadNotifiedKeys(activePlayer.id);
    setFeed(loadStoredFeed(activePlayer.id));
  }, [activePlayer.id, isAllowed]);

  // Listen for custom activity events emitted in the same tab or storage changes across tabs
  useEffect(() => {
    const handleCustomEvent = () => setActivityTick((t) => t + 1);
    const handleStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === ACTIVITY_EVENTS_STORAGE_KEY ||
        e.key.startsWith(NOTIFIED_KEYS_STORAGE_PREFIX) ||
        e.key.startsWith(NOTIF_FEED_STORAGE_PREFIX) ||
        e.key.startsWith(RSVP_SNAPSHOT_STORAGE_PREFIX)
      ) {
        setActivityTick((t) => t + 1);
      }
    };
    window.addEventListener('courtpulse-club-activity', handleCustomEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('courtpulse-club-activity', handleCustomEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  // Phones ask from the bell instead, so a sheet never covers the first screen.
  const showPermissionPopup =
    !isPhone &&
    !isAllowed &&
    dismissedPromptForPlayerId !== activePlayer.id &&
    !isPromptSnoozed(activePlayer.id);

  // Close the bell dropdown on Escape
  useEffect(() => {
    if (!bellMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBellMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [bellMenuOpen]);

  // Keep bell dropdown anchored to the bell button on window resize/scroll
  const updateBellAnchor = useCallback(() => {
    if (!bellButtonRef.current || typeof window === 'undefined') return;
    const rect = bellButtonRef.current.getBoundingClientRect();
    // Clamped on both sides: a right-edge anchor alone put the panel off the left of a phone.
    setBellAnchorRect(
      anchorPanelBelow(rect, window.innerWidth, BELL_PANEL_MAX_WIDTH_PX)
    );
  }, []);

  useEffect(() => {
    if (!bellMenuOpen) return;
    updateBellAnchor();
    window.addEventListener('resize', updateBellAnchor);
    window.addEventListener('scroll', updateBellAnchor, true);
    return () => {
      window.removeEventListener('resize', updateBellAnchor);
      window.removeEventListener('scroll', updateBellAnchor, true);
    };
  }, [bellMenuOpen, updateBellAnchor]);

  const ownsAnyClub = useMemo(
    () =>
      clubs.some(
        (c) =>
          c.clubOwnerPlayerId === activePlayer.id || canManageClubById(c.id)
      ),
    [clubs, activePlayer.id, canManageClubById]
  );

  const handleRequestBrowserPermission = () => {
    // Enable in-app notifications and close the prompt immediately. The native browser
    // permission request can stay pending forever (Chrome's quiet permission UI, installed
    // PWAs, iframes), so it must never gate the UI update.
    saveUserAllowedNotifications(activePlayer.id, true);
    setAllowedVersion((v) => v + 1);
    setBellMenuOpen(false);
    setDismissedPromptForPlayerId(activePlayer.id);

    if (
      isBrowserNotificationSupported() &&
      Notification.permission === 'default' &&
      typeof Notification.requestPermission === 'function'
    ) {
      try {
        // Callback form is required by older Safari; modern browsers also return a promise.
        const pending = Notification.requestPermission(() => {});
        if (pending && typeof pending.catch === 'function') {
          pending.catch(() => {});
        }
      } catch {
        // Ignore browser iframe restriction errors
      }
    }
  };

  const handleDismissPrompt = () => {
    snoozePrompt(activePlayer.id);
    setDismissedPromptForPlayerId(activePlayer.id);
  };

  const scheduleToastAutoDismiss = useCallback((toastId: string) => {
    const existing = toastTimersRef.current.get(toastId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(toastId);
      setActiveToasts((prev) => prev.filter((t) => t.id !== toastId));
    }, TOAST_AUTO_DISMISS_MS);
    toastTimersRef.current.set(toastId, timer);
  }, []);

  const pauseToastAutoDismiss = useCallback((toastId: string) => {
    const existing = toastTimersRef.current.get(toastId);
    if (existing) {
      clearTimeout(existing);
      toastTimersRef.current.delete(toastId);
    }
  }, []);

  const pushNotifications = useCallback(
    (newItems: Omit<AppNotificationItem, 'id' | 'createdAtMs' | 'read'>[]) => {
      // Strictly guard: never push or display notifications if the user has not allowed them yet
      if (!hasUserAllowedNotifications(activePlayer.id)) return;
      if (newItems.length === 0) return;

      // Reload latest keys from localStorage so other tabs' writes are not clobbered
      const keys = loadNotifiedKeys(activePlayer.id);
      notifiedKeysRef.current = keys;

      const createdNow: AppNotificationItem[] = [];
      const nowStamp = Date.now();

      newItems.forEach((item, idx) => {
        if (keys.has(item.dedupKey)) return;
        keys.add(item.dedupKey);
        const fullItem: AppNotificationItem = {
          ...item,
          id: `notif_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          // Real event time when known (never in the future); detection time otherwise
          createdAtMs: item.occurredAtMs ? Math.min(item.occurredAtMs, nowStamp) : nowStamp + idx,
          read: false,
        };
        createdNow.push(fullItem);
      });

      if (createdNow.length === 0) return;
      // Alerts arriving together are built oldest-first; the bell and toasts show newest first
      const chronological = [...createdNow];
      createdNow.reverse();

      saveNotifiedKeys(activePlayer.id, keys);

      const latestFeed = loadStoredFeed(activePlayer.id);
      const next = mergeNotificationsIntoFeed(latestFeed, createdNow, 40);
      saveStoredFeed(activePlayer.id, next);
      setFeed(next);

      const mergedToasts = mergeNotificationsIntoToasts(
        activeToastsRef.current,
        createdNow,
        4
      );
      activeToastsRef.current = mergedToasts.nextToasts;
      setActiveToasts(mergedToasts.nextToasts);

      mergedToasts.activeIdsToSchedule.forEach((toastId) => {
        scheduleToastAutoDismiss(toastId);
      });
      chronological.forEach((n) => {
        fireBrowserSystemNotification(
          n.title,
          n.body,
          n.replaceKey || n.dedupKey
        );
      });
    },
    [activePlayer.id, scheduleToastAutoDismiss]
  );

  // Core Notification Detection Effect — ONLY runs when the current user has allowed notifications
  useEffect(() => {
    if (!dataReady || !isAllowed || !hasUserAllowedNotifications(activePlayer.id)) {
      return;
    }

    // Refresh in-memory notified keys and feed from localStorage to reflect updates from other tabs
    notifiedKeysRef.current = loadNotifiedKeys(activePlayer.id);
    // Drop stale alerts (old, or about sessions that are gone) before showing the stored feed
    const storedFeed = loadStoredFeed(activePlayer.id);
    const tidyFeed = pruneNotificationFeed(storedFeed, {
      sessions,
      rsvps,
      clubs,
      activePlayerId: activePlayer.id,
    });
    if (tidyFeed !== storedFeed) saveStoredFeed(activePlayer.id, tidyFeed);
    setFeed(tidyFeed);

    const prevSnapshot = loadRsvpSnapshot(activePlayer.id);
    const activityEvents = loadActivityEvents();

    const evaluated = evaluateClubAndSessionNotifications({
      activePlayer,
      clubs,
      sessions,
      rsvps,
      activityEvents,
      prevSnapshot,
      notifiedKeys: notifiedKeysRef.current,
      canManageClubById: (clubId) => canManageClubByIdRef.current(clubId),
      wallets,
      walletsReady,
    });

    notifiedKeysRef.current = evaluated.notifiedKeys;
    if (evaluated.keysMutated) {
      saveNotifiedKeys(activePlayer.id, evaluated.notifiedKeys);
    }

    saveRsvpSnapshot(activePlayer.id, evaluated.nextSnapshot);

    if (evaluated.pendingToQueue.length > 0) {
      pushNotifications(evaluated.pendingToQueue);
    }
  }, [
    dataReady,
    isAllowed,
    activePlayer,
    clubs,
    sessions,
    rsvps,
    wallets,
    walletsReady,
    ownsAnyClub,
    activityTick,
    pushNotifications,
  ]);

  const unreadCount = useMemo(
    () => (isAllowed ? feed.filter((item) => !item.read).length : 0),
    [feed, isAllowed]
  );

  const handleDismissItem = (id: string) => {
    pauseToastAutoDismiss(id);
    setActiveToasts((prev) => prev.filter((t) => t.id !== id));
    setFeed((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveStoredFeed(activePlayer.id, next);
      return next;
    });
  };

  const handleClearAll = () => {
    toastTimersRef.current.forEach((timer) => clearTimeout(timer));
    toastTimersRef.current.clear();
    setActiveToasts([]);
    setFeed([]);
    saveStoredFeed(activePlayer.id, []);
  };

  const handleDismissToast = (id: string) => {
    pauseToastAutoDismiss(id);
    setActiveToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleNotificationAction = (item: AppNotificationItem) => {
    pauseToastAutoDismiss(item.id);
    setFeed((prev) => {
      const next = prev.map((n) =>
        n.id === item.id ? { ...n, read: true } : n
      );
      saveStoredFeed(activePlayer.id, next);
      return next;
    });
    setActiveToasts((prev) => prev.filter((t) => t.id !== item.id));
    setBellMenuOpen(false);
    // Alerts about a club wallet (a received pass) are not about one session: nothing to open.
    if (item.sessionId) onOpenSessionDetail(item.sessionId, item.openPaymentOnClick);
  };

  const closeBellMenu = () => setBellMenuOpen(false);
  const clubNameFor = (item: AppNotificationItem) => clubs.find((c) => c.id === item.clubId)?.name;
  const panel = (
    <NotificationsPanel
      isAllowed={isAllowed}
      feed={feed}
      unreadCount={unreadCount}
      ownsAnyClub={ownsAnyClub}
      clubNameFor={clubNameFor}
      onAllow={handleRequestBrowserPermission}
      onAction={handleNotificationAction}
      onDismissItem={handleDismissItem}
      onClearAll={handleClearAll}
      onClose={closeBellMenu}
    />
  );

  // Portaled to document.body: the header's backdrop-blur would otherwise become the containing
  // block for anything fixed inside it.
  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  const portaledOverlays = portalTarget
    ? createPortal(
        <>
          <AnimatePresence>
            {bellMenuOpen && !isPhone && (
              <React.Fragment key="bell-panel">
                <div className="fixed inset-0 z-[80]" onClick={closeBellMenu} aria-hidden="true" />
                <motion.div
                  role="dialog"
                  aria-label="Notifications"
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  style={
                    bellAnchorRect
                      ? {
                          top: `${bellAnchorRect.top}px`,
                          left: `${bellAnchorRect.left}px`,
                          width: `${bellAnchorRect.width}px`,
                        }
                      : { top: '56px', right: '12px' }
                  }
                  className="fixed z-[85] origin-top-right w-[min(calc(100vw-1.5rem),24rem)] max-h-[min(40rem,calc(100dvh-5rem))] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900 shadow-[0_24px_64px_-12px_rgba(6,24,17,0.35),0_0_0_1px_rgba(12,32,24,0.06)] dark:ring-1 dark:ring-white/10"
                >
                  {panel}
                </motion.div>
              </React.Fragment>
            )}
          </AnimatePresence>

          {/* Bottom of the screen, clear of the tab bar, so alerts never cover the page's actions */}
          {isAllowed && !bellMenuOpen && (
            <div
              aria-live="polite"
              className="fixed z-[90] inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:inset-x-auto md:right-6 md:bottom-6 md:w-96 space-y-2 pointer-events-none"
            >
              <AnimatePresence>
                {activeToasts.map((toast) => (
                  <NotificationToast
                    key={toast.id}
                    toast={toast}
                    clubName={clubNameFor(toast)}
                    onAction={handleNotificationAction}
                    onDismiss={handleDismissToast}
                    onPauseTimer={pauseToastAutoDismiss}
                    onResumeTimer={scheduleToastAutoDismiss}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </>,
        portalTarget
      )
    : null;

  return (
    <>
      <div className="relative">
        <button
          ref={bellButtonRef}
          type="button"
          onClick={() => {
            updateBellAnchor();
            setBellMenuOpen((prev) => {
              const next = !prev;
              if (next) {
                toastTimersRef.current.forEach((timer) => clearTimeout(timer));
                toastTimersRef.current.clear();
                setActiveToasts([]);
              }
              return next;
            });
          }}
          className={`relative size-11 md:size-10 rounded-full inline-flex items-center justify-center transition-[background-color,transform] cursor-pointer active:scale-94 ${
            bellMenuOpen
              ? 'bg-slate-900/8 dark:bg-white/12 text-slate-900 dark:text-white'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/6 dark:hover:bg-white/8'
          }`}
          aria-label="Notifications"
          aria-expanded={bellMenuOpen}
          title={
            !isAllowed
              ? 'Notifications paused — click to enable'
              : unreadCount > 0
              ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`
              : 'Notifications'
          }
        >
          <Bell className="size-[22px] md:size-5" strokeWidth={1.9} />
          <AnimatePresence>
            {isAllowed && unreadCount > 0 && (
              <motion.span
                key={unreadCount > 9 ? '9+' : unreadCount}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                className="absolute top-1 right-1 min-w-4.5 h-4.5 px-1 rounded-full bg-emerald-600 text-white font-mono text-3xs font-bold flex items-center justify-center ring-2 ring-[var(--app-ground)]"
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </motion.span>
            )}
          </AnimatePresence>
          {!isAllowed && (
            <span className="absolute top-2 right-2.5 size-2.5 rounded-full bg-amber-500 ring-2 ring-[var(--app-ground)]" />
          )}
        </button>
      </div>
      {portaledOverlays}
      <Dialog open={bellMenuOpen && isPhone} onClose={closeBellMenu} label="Notifications">
        {panel}
      </Dialog>
      <NotificationPrompt
        open={showPermissionPopup && !holdPrompt}
        ownsAnyClub={ownsAnyClub}
        onAllow={handleRequestBrowserPermission}
        onLater={handleDismissPrompt}
      />
    </>
  );
};
