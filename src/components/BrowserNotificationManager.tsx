import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AppNotificationItem } from '../utils/notificationLogic';
import { isPromptSnoozed, snoozePrompt } from '../utils/notificationStorage';
import { anchorPanelBelow } from '../utils/popoverPosition';
import { onSystemNotificationOpened, type NotificationTarget } from '../utils/systemNotifications';
import { NotificationPrompt } from './notifications/NotificationPrompt';
import { NotificationsPanel } from './notifications/NotificationsPanel';
import { NotificationToast } from './notifications/NotificationToast';
import { useIsPhone } from './notifications/useIsPhone';
import { useNotificationCenter, type NotificationSource } from './notifications/useNotificationCenter';
import { Dialog } from './ui/Dialog';
import { EASE_OUT } from './ui/motion';

/** 24rem: the widest the notifications panel gets (it shrinks on a phone). */
const BELL_PANEL_MAX_WIDTH_PX = 384;

interface BrowserNotificationManagerProps extends NotificationSource {
  onOpenSessionDetail: (sessionId: string, openPayInfo?: boolean) => void;
  onOpenClub: (clubId: string) => void;
  /** Another dialog is asking for something: the alerts question waits its turn. */
  holdPrompt?: boolean;
}

/** The bell in the header, its list, the pop-up alerts and the question that turns them on. */
export const BrowserNotificationManager: React.FC<BrowserNotificationManagerProps> = ({
  onOpenSessionDetail,
  onOpenClub,
  holdPrompt = false,
  ...source
}) => {
  const { activePlayer, clubs, canManageClubById } = source;
  const isPhone = useIsPhone();
  const alerts = useNotificationCenter(source);
  const { isOn, unreadCount } = alerts;

  const [answeredPromptFor, setAnsweredPromptFor] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ top: number; left: number; width: number } | null>(null);
  const bellRef = useRef<HTMLButtonElement | null>(null);

  // Phones ask from the bell instead, so a sheet never covers the first screen.
  const showPrompt =
    !isPhone && !isOn && answeredPromptFor !== activePlayer.id && !isPromptSnoozed(activePlayer.id);

  // What was on screen has been seen: closing the list clears the count on the bell.
  const { markAllRead } = alerts;
  const closePanel = useCallback(() => {
    setPanelOpen(false);
    if (isOn && unreadCount > 0) markAllRead();
  }, [isOn, unreadCount, markAllRead]);

  useEffect(() => {
    setPanelOpen(false);
  }, [activePlayer.id]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [panelOpen, closePanel]);

  const updateAnchor = useCallback(() => {
    if (!bellRef.current) return;
    // Clamped on both sides: a right-edge anchor alone put the panel off the left of a phone.
    setAnchor(
      anchorPanelBelow(bellRef.current.getBoundingClientRect(), window.innerWidth, BELL_PANEL_MAX_WIDTH_PX)
    );
  }, []);
  useEffect(() => {
    if (!panelOpen) return;
    updateAnchor();
    window.addEventListener('resize', updateAnchor);
    window.addEventListener('scroll', updateAnchor, true);
    return () => {
      window.removeEventListener('resize', updateAnchor);
      window.removeEventListener('scroll', updateAnchor, true);
    };
  }, [panelOpen, updateAnchor]);

  const ownsAnyClub = useMemo(
    () => clubs.some((c) => c.clubOwnerPlayerId === activePlayer.id || canManageClubById(c.id)),
    [clubs, activePlayer.id, canManageClubById]
  );
  const clubNameFor = (item: AppNotificationItem) => clubs.find((c) => c.id === item.clubId)?.name;

  const openTarget = (target: NotificationTarget) => {
    if (target.sessionId) onOpenSessionDetail(target.sessionId, target.openPayment);
    else if (target.opensClub && target.clubId) onOpenClub(target.clubId);
    else setPanelOpen(true);
  };
  const openTargetRef = useRef(openTarget);
  openTargetRef.current = openTarget;
  useEffect(() => onSystemNotificationOpened((target) => openTargetRef.current(target)), []);

  const handleAction = (item: AppNotificationItem) => {
    alerts.markRead(item);
    // A received pass or a cancelled session has nothing to open.
    if (!item.sessionId && !item.opensClub) return;
    if (panelOpen) closePanel();
    openTarget({
      clubId: item.clubId,
      sessionId: item.sessionId,
      openPayment: item.openPaymentOnClick,
      opensClub: item.opensClub,
    });
  };

  const panel = (
    <NotificationsPanel
      isAllowed={isOn}
      permission={alerts.permission}
      feed={alerts.feed}
      unreadCount={unreadCount}
      ownsAnyClub={ownsAnyClub}
      clubNameFor={clubNameFor}
      onAllow={() => {
        setPanelOpen(false);
        alerts.turnOn();
      }}
      onTurnOff={() => {
        setPanelOpen(false);
        alerts.turnOff();
      }}
      onAskPermission={alerts.askSystemPermission}
      onAction={handleAction}
      onDismissItem={alerts.dismiss}
      onClearAll={alerts.clearAll}
      onClose={closePanel}
    />
  );

  // Portaled to document.body: the header's backdrop-blur would otherwise become the containing
  // block for anything fixed inside it.
  const overlays = createPortal(
    <>
      <AnimatePresence>
        {panelOpen && !isPhone && (
          <React.Fragment key="bell-panel">
            <div className="fixed inset-0 z-[80]" onClick={closePanel} aria-hidden="true" />
            <motion.div
              role="dialog"
              aria-label="Notifications"
              initial={{ opacity: 0, y: -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              style={
                anchor
                  ? { top: `${anchor.top}px`, left: `${anchor.left}px`, width: `${anchor.width}px` }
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
      {isOn && !panelOpen && (
        <div
          aria-live="polite"
          className="fixed z-[90] inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:inset-x-auto md:right-6 md:bottom-6 md:w-96 space-y-2 pointer-events-none"
        >
          <AnimatePresence>
            {alerts.toasts.map((toast) => (
              <NotificationToast
                key={toast.id}
                toast={toast}
                clubName={clubNameFor(toast)}
                onAction={handleAction}
                onDismiss={alerts.dismissToast}
                onPauseTimer={alerts.pauseToast}
                onResumeTimer={alerts.resumeToast}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </>,
    document.body
  );

  return (
    <>
      <div className="relative">
        <button
          ref={bellRef}
          type="button"
          onClick={() => {
            if (panelOpen) {
              closePanel();
              return;
            }
            updateAnchor();
            alerts.dismissAllToasts();
            setPanelOpen(true);
          }}
          className={`relative size-11 md:size-10 rounded-full inline-flex items-center justify-center transition-[background-color,transform] cursor-pointer active:scale-94 ${
            panelOpen
              ? 'bg-slate-900/8 dark:bg-white/12 text-slate-900 dark:text-white'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/6 dark:hover:bg-white/8'
          }`}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          aria-expanded={panelOpen}
          title={isOn ? 'Notifications' : 'Alerts are off'}
        >
          <Bell className="size-[22px] md:size-5" strokeWidth={1.9} />
          <AnimatePresence>
            {unreadCount > 0 && (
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
          {!isOn && (
            <span className="absolute top-2 right-2.5 size-2.5 rounded-full bg-amber-500 ring-2 ring-[var(--app-ground)]" />
          )}
        </button>
      </div>
      {overlays}
      <Dialog open={panelOpen && isPhone} onClose={closePanel} label="Notifications">
        {panel}
      </Dialog>
      <NotificationPrompt
        open={showPrompt && !holdPrompt}
        ownsAnyClub={ownsAnyClub}
        onAllow={() => {
          setAnsweredPromptFor(activePlayer.id);
          alerts.turnOn();
        }}
        onLater={() => {
          snoozePrompt(activePlayer.id);
          setAnsweredPromptFor(activePlayer.id);
        }}
      />
    </>
  );
};
