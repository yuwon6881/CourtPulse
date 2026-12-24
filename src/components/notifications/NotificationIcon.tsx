import React from 'react';
import {
  CalendarPlus,
  CalendarSync,
  CalendarX,
  CircleCheck,
  Receipt,
  Ticket,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationCategory } from '../../utils/notificationLogic';

/** Colour follows the app's meaning: amber is money or a change to act on, blue is a payment, rose is a loss. */
const CATEGORY: Record<NotificationCategory, { icon: LucideIcon; tone: 'brand' | 'warning' | 'info' | 'danger' }> = {
  new_unjoined_session: { icon: CalendarPlus, tone: 'brand' },
  fees_finalized: { icon: Receipt, tone: 'warning' },
  owner_player_joined: { icon: UserCheck, tone: 'brand' },
  owner_player_left: { icon: UserMinus, tone: 'danger' },
  owner_player_paid: { icon: CircleCheck, tone: 'info' },
  owner_guest_changed: { icon: Users, tone: 'brand' },
  owner_session_full: { icon: Users, tone: 'warning' },
  owner_join_request: { icon: UserPlus, tone: 'info' },
  member_payment_update: { icon: CircleCheck, tone: 'info' },
  member_session_update: { icon: CalendarSync, tone: 'warning' },
  member_session_cancelled: { icon: CalendarX, tone: 'danger' },
  member_added_to_session: { icon: UserCheck, tone: 'brand' },
  member_share_adjusted: { icon: Receipt, tone: 'warning' },
  member_removed_from_session: { icon: UserMinus, tone: 'danger' },
  member_pass_received: { icon: Ticket, tone: 'brand' },
  member_credit_received: { icon: Wallet, tone: 'brand' },
  member_join_approved: { icon: CircleCheck, tone: 'brand' },
};

const TILE = {
  brand: 'bg-emerald-100/80 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300',
  warning: 'bg-amber-100/80 dark:bg-amber-400/12 text-amber-700 dark:text-amber-300',
  info: 'bg-blue-100/80 dark:bg-blue-400/12 text-blue-700 dark:text-blue-300',
  danger: 'bg-rose-100/80 dark:bg-rose-400/12 text-rose-700 dark:text-rose-300',
};

const ON_DARK = {
  brand: 'text-emerald-300',
  warning: 'text-amber-300',
  info: 'text-blue-300',
  danger: 'text-rose-300',
};

export const NotificationIcon: React.FC<{ category: NotificationCategory; surface?: 'panel' | 'toast' }> = ({
  category,
  surface = 'panel',
}) => {
  const { icon: Icon, tone } = CATEGORY[category];
  if (surface === 'toast') return <Icon aria-hidden="true" className={`size-5 shrink-0 ${ON_DARK[tone]}`} />;
  return (
    <span aria-hidden="true" className={`size-10 rounded-full flex items-center justify-center shrink-0 ${TILE[tone]}`}>
      <Icon className="size-[18px]" />
    </span>
  );
};
