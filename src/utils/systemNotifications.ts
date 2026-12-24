/** Alerts outside the app: the browser's or phone's own notifications. The bell and toasts are separate. */

export type SystemPermission = NotificationPermission | 'unsupported';

/** Where tapping a system notification leads. */
export interface NotificationTarget {
  clubId: string;
  sessionId: string;
  openPayment?: boolean;
  opensClub?: boolean;
}

const WORKER_URL = '/notifications-sw.js';
const OPEN_MESSAGE = 'courtpulse-open-notification';
const WORKER_READY_TIMEOUT_MS = 4000;

export function getSystemPermission(): SystemPermission {
  return typeof window !== 'undefined' && 'Notification' in window
    ? Notification.permission
    : 'unsupported';
}

/** Asks the browser. It can stay unanswered for good, so nothing may wait for it. */
export function requestSystemPermission(onAnswer: () => void): void {
  if (getSystemPermission() !== 'default') return;
  try {
    // The callback form is for older Safari; elsewhere the promise answers too.
    const pending = Notification.requestPermission(onAnswer);
    if (pending && typeof pending.then === 'function') pending.then(onAnswer, () => undefined);
  } catch {
    // Not allowed here (an embedded frame, for example).
  }
}

let worker: Promise<ServiceWorkerRegistration | null> | null = null;

/** Phones only show notifications through a service worker; get it ready before the first alert. */
export function prepareSystemNotifications(): Promise<ServiceWorkerRegistration | null> {
  if (getSystemPermission() !== 'granted' || !('serviceWorker' in navigator)) return Promise.resolve(null);
  if (!worker) {
    worker = Promise.race([
      navigator.serviceWorker.register(WORKER_URL).then(() => navigator.serviceWorker.ready),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), WORKER_READY_TIMEOUT_MS)),
    ]).catch(() => null);
    void worker.then((ready) => {
      if (!ready) worker = null;
    });
  }
  return worker;
}

/** Nobody needs a system notification about something the app in front of them is showing. */
const isAppInFront = (): boolean => document.visibilityState === 'visible' && document.hasFocus();

export async function showSystemNotification(alert: {
  title: string;
  body: string;
  tag: string;
  target: NotificationTarget;
}): Promise<void> {
  if (getSystemPermission() !== 'granted' || isAppInFront()) return;
  const options: NotificationOptions = {
    body: alert.body,
    tag: alert.tag,
    icon: '/icon-192.png',
    data: alert.target,
  };
  try {
    const registration = await prepareSystemNotifications();
    if (registration) {
      await registration.showNotification(alert.title, options);
      return;
    }
    const shown = new Notification(alert.title, options);
    shown.onclick = () => {
      window.focus();
      shown.close();
      window.postMessage({ type: OPEN_MESSAGE, target: alert.target }, window.location.origin);
    };
  } catch {
    // The bell and the toast already have it.
  }
}

/** Calls back when a system notification is tapped while the app is open. */
export function onSystemNotificationOpened(open: (target: NotificationTarget) => void): () => void {
  const handle = (event: MessageEvent) => {
    const fromWorker = typeof ServiceWorker !== 'undefined' && event.source instanceof ServiceWorker;
    if (!fromWorker && event.source !== window) return;
    const data = event.data as { type?: string; target?: NotificationTarget } | null;
    if (data?.type === OPEN_MESSAGE && typeof data.target?.sessionId === 'string') open(data.target);
  };
  window.addEventListener('message', handle);
  navigator.serviceWorker?.addEventListener('message', handle);
  return () => {
    window.removeEventListener('message', handle);
    navigator.serviceWorker?.removeEventListener('message', handle);
  };
}
