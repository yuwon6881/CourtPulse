import React from 'react';
import { Bell, BellOff, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import type { AppNotificationItem } from '../../utils/notificationLogic';
import type { SystemPermission } from '../../utils/systemNotifications';
import { Button, IconButton } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { NotificationRow } from './NotificationRow';

interface NotificationsPanelProps {
  isAllowed: boolean;
  /** Whether this browser or phone may show alerts outside the app. */
  permission: SystemPermission;
  feed: AppNotificationItem[];
  unreadCount: number;
  ownsAnyClub: boolean;
  clubNameFor: (item: AppNotificationItem) => string | undefined;
  onAllow: () => void;
  onTurnOff: () => void;
  onAskPermission: () => void;
  onAction: (item: AppNotificationItem) => void;
  onDismissItem: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

/** What the bell opens: a sheet on phones, a popover beside the bell from `sm` up. Same content in both. */
export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  isAllowed,
  permission,
  feed,
  unreadCount,
  ownsAnyClub,
  clubNameFor,
  onAllow,
  onTurnOff,
  onAskPermission,
  onAction,
  onDismissItem,
  onClearAll,
  onClose,
}) => (
  <>
    <div className="shrink-0 pl-5 sm:pl-4 pr-3 sm:pr-2 pt-1 pb-2 sm:py-2 min-h-12 flex flex-wrap items-center justify-between gap-x-2">
      <h2 className="text-lg sm:text-base font-bold text-slate-900 dark:text-white font-display">
        Notifications
        {isAllowed && unreadCount > 0 && (
          <span className="ml-2 text-xs font-semibold font-sans tracking-normal text-emerald-700 dark:text-emerald-400">
            {unreadCount} new
          </span>
        )}
      </h2>
      <div className="ml-auto flex items-center">
        {isAllowed && feed.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClearAll}>
            Clear all
          </Button>
        )}
        <IconButton label="Close notifications" size="sm" onClick={onClose}>
          <X />
        </IconButton>
      </div>
    </div>

    {!isAllowed ? (
      <EmptyState
        size="inline"
        icon={<BellOff />}
        title="Alerts are off"
        className="max-sm:pb-[max(2.5rem,env(safe-area-inset-bottom))]"
        action={
          <Button variant="primary" onClick={onAllow}>
            Turn on alerts
          </Button>
        }
      >
        Hear about new sessions and what you owe
        {ownsAnyClub ? ', and when players join, leave or pay.' : ' as soon as it happens.'}
      </EmptyState>
    ) : feed.length === 0 ? (
      <EmptyState size="inline" icon={<Bell />} title="You're up to date">
        New sessions, final costs and changes to your bookings show up here.
      </EmptyState>
    ) : (
      <ul className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain divide-y divide-slate-200/70 dark:divide-white/6">
        <AnimatePresence initial={false}>
          {feed.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              clubName={clubNameFor(item)}
              onAction={onAction}
              onDismiss={onDismissItem}
            />
          ))}
        </AnimatePresence>
      </ul>
    )}

    {isAllowed && (
      <div className="shrink-0 border-t border-slate-200/70 dark:border-white/6 pl-5 sm:pl-4 pr-3 sm:pr-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-2 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {permission === 'granted'
            ? 'Alerts are on while CourtPulse is open.'
            : permission === 'denied'
            ? 'Your browser blocks alerts outside the app. You can allow them in its settings.'
            : 'Alerts only show inside the app.'}
        </p>
        <div className="flex shrink-0">
          {permission === 'default' && (
            <Button variant="ghost" size="sm" onClick={onAskPermission}>
              Show outside
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onTurnOff}>
            Turn off
          </Button>
        </div>
      </div>
    )}
  </>
);
