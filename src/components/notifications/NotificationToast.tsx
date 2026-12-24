import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import type { AppNotificationItem } from '../../utils/notificationLogic';
import { SPRING } from '../ui/motion';
import { NotificationIcon } from './NotificationIcon';
import { describeNotificationBody, describeNotificationTitle } from './notificationText';

const SWIPE_DISMISS_OFFSET_PX = 72;
const SWIPE_DISMISS_VELOCITY_PX = 350;

interface NotificationToastProps {
  toast: AppNotificationItem;
  clubName?: string;
  onAction: (item: AppNotificationItem) => void;
  onDismiss: (id: string) => void;
  onPauseTimer: (id: string) => void;
  onResumeTimer: (id: string) => void;
}

/** Same card as `ui/Toast`, with a place to go: tap it to open the session, swipe or close to drop it. */
export const NotificationToast: React.FC<NotificationToastProps> = ({
  toast,
  clubName,
  onAction,
  onDismiss,
  onPauseTimer,
  onResumeTimer,
}) => {
  const x = useMotionValue(0);
  const opacity = useTransform(x, [-160, 0, 160], [0.25, 1, 0.25]);
  const didDragRef = useRef(false);

  const handleDragStart = () => {
    didDragRef.current = true;
    onPauseTimer(toast.id);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (
      Math.abs(info.offset.x) > SWIPE_DISMISS_OFFSET_PX ||
      Math.abs(info.velocity.x) > SWIPE_DISMISS_VELOCITY_PX
    ) {
      onDismiss(toast.id);
      return;
    }
    onResumeTimer(toast.id);
    window.setTimeout(() => {
      didDragRef.current = false;
    }, 80);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      transition={SPRING.soft}
      className="pointer-events-auto"
    >
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.5}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onMouseEnter={() => onPauseTimer(toast.id)}
        onMouseLeave={() => onResumeTimer(toast.id)}
        style={{ x, opacity, touchAction: 'pan-y' }}
        className="rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-[0_16px_40px_-8px_rgba(6,24,17,0.45)] dark:ring-1 dark:ring-white/10 pr-2 flex items-start select-none"
      >
        <button
          type="button"
          onClick={() => {
            if (!didDragRef.current) onAction(toast);
          }}
          className="flex-1 min-w-0 pl-4 pr-2 py-3 flex items-start gap-3 text-left cursor-pointer rounded-2xl"
        >
          <span className="mt-px">
            <NotificationIcon category={toast.category} surface="toast" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-sm font-semibold break-words">{describeNotificationTitle(toast.title)}</span>
            <span className={`text-xs text-white/75 break-words ${toast.sessionId ? 'line-clamp-3' : 'block'}`}>
              {describeNotificationBody(toast.body, clubName)}
            </span>
            {(toast.sessionId || toast.opensClub) && (
              <span className="block mt-1.5 text-xs font-semibold text-emerald-300">
                {!toast.sessionId ? 'View club' : toast.openPaymentOnClick ? 'Pay your share' : 'View session'}
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="mt-1 size-11 md:size-10 shrink-0 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="size-4" />
        </button>
      </motion.div>
    </motion.div>
  );
};
