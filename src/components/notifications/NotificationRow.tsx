import React from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { formatRelativeTime, type AppNotificationItem } from '../../utils/notificationLogic';
import { IconButton } from '../ui/Button';
import { EASE_OUT } from '../ui/motion';
import { NotificationIcon } from './NotificationIcon';
import { describeNotificationBody, describeNotificationTitle } from './notificationText';

interface NotificationRowProps {
  item: AppNotificationItem;
  clubName?: string;
  onAction: (item: AppNotificationItem) => void;
  onDismiss: (id: string) => void;
}

export const NotificationRow: React.FC<NotificationRowProps> = ({ item, clubName, onAction, onDismiss }) => (
  <motion.li
    layout="position"
    initial={{ opacity: 0, y: -4 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, height: 0, transition: { duration: 0.2, ease: EASE_OUT } }}
    className="relative group overflow-hidden"
  >
    <button
      type="button"
      onClick={() => onAction(item)}
      className="w-full text-left pl-5 pr-14 sm:pl-4 sm:pr-12 py-3.5 flex items-start gap-3 cursor-pointer transition-colors hover:bg-slate-900/3 dark:hover:bg-white/4 focus-visible:-outline-offset-2"
    >
      <span className="relative">
        <NotificationIcon category={item.category} />
        {!item.read && (
          <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-emerald-600 dark:bg-emerald-400 ring-2 ring-white dark:ring-slate-900" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`line-clamp-2 text-sm break-words ${
            item.read
              ? 'font-medium text-slate-700 dark:text-slate-300'
              : 'font-bold text-slate-900 dark:text-white'
          }`}
        >
          {!item.read && <span className="sr-only">Unread: </span>}
          {describeNotificationTitle(item.title)}
        </span>
        {/* The session behind the row has the full story; a row that opens nothing shows all of it. */}
        <span
          className={`text-xs text-slate-600 dark:text-slate-400 break-words ${
            item.sessionId ? 'line-clamp-3' : 'block'
          }`}
        >
          {describeNotificationBody(item.body, clubName)}
        </span>
        <span className="flex gap-1.5 text-2xs text-slate-500 dark:text-slate-400 mt-1">
          {clubName && (
            <>
              <span className="truncate">{clubName}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="shrink-0">{formatRelativeTime(item.createdAtMs)}</span>
        </span>
      </span>
    </button>
    <IconButton
      size="sm"
      label={`Dismiss notification: ${describeNotificationTitle(item.title)}`}
      title="Dismiss"
      onClick={() => onDismiss(item.id)}
      className="absolute! top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 text-slate-400! hover:text-slate-900! dark:hover:text-white! [@media(hover:hover)]:sm:opacity-0 [@media(hover:hover)]:sm:group-hover:opacity-100 focus-visible:opacity-100!"
    >
      <X />
    </IconButton>
  </motion.li>
);
