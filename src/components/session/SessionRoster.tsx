import React from 'react';
import {
  Banknote,
  Check,
  Coins,
  Gift,
  Pencil,
  Search,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AttendanceOutcome, SessionRsvp } from '../../types';
import { MAX_GUESTS_PER_PLAYER } from '../../utils/badmintonLogic';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { EmptyState } from '../ui/EmptyState';
import { SegmentedControl, StyledInput } from '../ui/FormControls';
import { EASE_OUT } from '../ui/motion';
import { SectionHeader } from '../ui/PageHeader';
import type { RosterRowView, RowTone } from './rosterRow';

const TONE_TEXT: Record<RowTone, string> = {
  neutral: 'text-slate-600 dark:text-slate-400',
  brand: 'text-emerald-700 dark:text-emerald-400',
  warning: 'text-amber-700 dark:text-amber-400',
  info: 'text-blue-700 dark:text-blue-400',
  danger: 'text-rose-700 dark:text-rose-400',
};

/** What the viewer may do to a row. A missing handler means the action is not offered. */
export interface RosterActions {
  onMarkAttendance?: (rsvp: SessionRsvp, outcome: AttendanceOutcome) => void;
  onSetGuests?: (rsvp: SessionRsvp, guests: number) => void;
  onRemove?: (rsvp: SessionRsvp) => void;
  onReceived?: (rsvp: SessionRsvp) => void;
  onNotReceived?: (rsvp: SessionRsvp) => void;
  onPartPayment?: (rsvp: SessionRsvp) => void;
  onWaive?: (rsvp: SessionRsvp) => void;
  onEditAmount?: (rsvp: SessionRsvp) => void;
  onSettleAdjustment?: (rsvp: SessionRsvp) => void;
}

interface RosterRowProps {
  view: RosterRowView;
  actions: RosterActions;
  /** Once play has started attendance is a visible switch; before that it is tucked into the menu. */
  showAttendance: boolean;
  spotsLeft: number;
  busy: boolean;
  /** Changes when rows join, leave or move. */
  orderKey: string;
}

const RosterRow: React.FC<RosterRowProps> = ({ view, actions, showAttendance, spotsLeft, busy, orderKey }) => {
  const { rsvp, guests, isSelf, status, detail, adjustment } = view;
  const noShow = rsvp.attendanceOutcome === 'no_show';
  const unsettled = view.paidStatus !== 'paid';
  const reported = view.paidStatus === 'pending_approval';

  const menu: ActionMenuItem[] = [];
  if (actions.onSetGuests) {
    const { onSetGuests } = actions;
    menu.push({
      label: guests === 0 ? 'Add a guest' : 'Add another guest',
      // The host may go over the limit on purpose, so a full session only gets a word of warning.
      description: spotsLeft < 1 ? 'Full, so this goes over the limit' : `Billed to ${rsvp.playerName}`,
      icon: <UserPlus />,
      disabled: busy || guests >= MAX_GUESTS_PER_PLAYER,
      onSelect: () => onSetGuests(rsvp, guests + 1),
    });
    if (guests > 0) {
      menu.push({
        label: 'Remove a guest',
        icon: <Users />,
        disabled: busy,
        onSelect: () => onSetGuests(rsvp, guests - 1),
      });
    }
  }
  if (actions.onMarkAttendance && !showAttendance) {
    const { onMarkAttendance } = actions;
    menu.push(
      noShow
        ? { label: 'Mark as present', icon: <UserCheck />, onSelect: () => onMarkAttendance(rsvp, 'present') }
        : { label: 'Mark as no-show', icon: <UserX />, onSelect: () => onMarkAttendance(rsvp, 'no_show') }
    );
  }
  if (unsettled && actions.onPartPayment) {
    const { onPartPayment } = actions;
    menu.push({ label: 'Record part payment', icon: <Coins />, onSelect: () => onPartPayment(rsvp) });
  }
  if (reported && actions.onNotReceived) {
    const { onNotReceived } = actions;
    menu.push({
      label: 'Not received',
      description: 'Asks them to check and send it again',
      icon: <X />,
      onSelect: () => onNotReceived(rsvp),
    });
  }
  if (unsettled && !reported && actions.onWaive) {
    const { onWaive } = actions;
    menu.push({ label: 'Waive the fee', icon: <Gift />, onSelect: () => onWaive(rsvp) });
  }
  if (actions.onEditAmount) {
    const { onEditAmount } = actions;
    menu.push({ label: 'Edit amount', icon: <Pencil />, onSelect: () => onEditAmount(rsvp) });
  }
  if (actions.onRemove) {
    const { onRemove } = actions;
    menu.push({
      label: 'Remove from session',
      icon: <UserMinus />,
      tone: 'danger',
      onSelect: () => onRemove(rsvp),
    });
  }

  const action =
    adjustment?.kind && actions.onSettleAdjustment ? (
      <Button size="sm" icon={<Check />} loading={busy} onClick={() => actions.onSettleAdjustment?.(rsvp)}>
        {adjustment.kind === 'due' ? 'Extra collected' : 'Refunded'}
      </Button>
    ) : unsettled && actions.onReceived ? (
      <Button
        size="sm"
        variant={reported ? 'tonal' : 'secondary'}
        icon={<Check />}
        onClick={() => actions.onReceived?.(rsvp)}
      >
        {reported ? 'Confirm' : 'Mark received'}
      </Button>
    ) : actions.onMarkAttendance && showAttendance ? (
      <SegmentedControl
        size="sm"
        fullWidth
        className="@[34rem]:w-fit"
        options={[
          { value: 'present', label: 'Present' },
          { value: 'no_show', label: 'No-show' },
        ]}
        value={noShow ? 'no_show' : 'present'}
        onChange={(value) => actions.onMarkAttendance?.(rsvp, value as AttendanceOutcome)}
      />
    ) : null;

  return (
    <motion.li
      layout="position"
      // Rows glide only when the list itself changes, not when something above it grows.
      layoutDependency={orderKey}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className="flex flex-wrap @[34rem]:flex-nowrap items-center gap-x-3 gap-y-2.5 py-3 pl-4 pr-2 sm:pl-5 sm:pr-3 min-h-16"
    >
      <Avatar name={rsvp.playerName} seed={rsvp.playerId} className={noShow ? 'opacity-50' : ''} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={`text-sm font-semibold break-words min-w-0 ${
              noShow ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {rsvp.playerName}
          </span>
          {isSelf && <Badge>You</Badge>}
          {view.outcome && <Badge tone="warning">{view.outcome}</Badge>}
        </p>
        {view.about && <p className="mt-0.5 text-2xs text-slate-600 dark:text-slate-400">{view.about}</p>}
        {detail && <p className={`mt-0.5 text-2xs font-medium ${TONE_TEXT[detail.tone]}`}>{detail.label}</p>}
      </div>

      {action && (
        <div className="order-last basis-full pl-13 pr-2 [&>*]:w-full @[34rem]:order-none @[34rem]:basis-auto @[34rem]:px-0 @[34rem]:[&>*]:w-auto shrink-0">{action}</div>
      )}

      <div className="text-right shrink-0 @[34rem]:min-w-24">
        <p className="text-sm font-semibold font-mono text-slate-900 dark:text-white">{view.shareLabel}</p>
        {status && (
          <p className={`text-2xs font-semibold whitespace-nowrap ${TONE_TEXT[status.tone]}`}>{status.label}</p>
        )}
      </div>
      {menu.length > 0 ? (
        <ActionMenu label={`More actions for ${rsvp.playerName}`} items={menu} className="max-sm:-ml-2" />
      ) : (
        <span aria-hidden="true" className="w-1 sm:w-2 shrink-0" />
      )}
    </motion.li>
  );
};

export type PaymentFilter = 'all' | 'pending_approval' | 'unpaid' | 'paid';

interface SessionRosterProps {
  rows: RosterRowView[];
  /** Rows left after search and payment filter. */
  visibleRows: RosterRowView[];
  actionsFor: (view: RosterRowView) => RosterActions;
  isRowBusy: (view: RosterRowView) => boolean;
  showAttendance: boolean;
  spotsLeft: number;
  /** Shown under the heading while the split is open. */
  hint?: string;
  notComing: string[];
  search: string;
  onSearch: (value: string) => void;
  paymentFilter: PaymentFilter;
  /** Counts for the payment filter; null hides it. */
  paymentCounts: { pending: number; unpaid: number; paid: number } | null;
  onPaymentFilter: (value: PaymentFilter) => void;
  onAddPlayer?: () => void;
  onConfirmAll?: () => void;
  confirmAllCount: number;
  confirmingAll: boolean;
}

/** Everyone in the session, what each pays, and the host's actions on each of them. */
export const SessionRoster: React.FC<SessionRosterProps> = ({
  rows,
  visibleRows,
  actionsFor,
  isRowBusy,
  showAttendance,
  spotsLeft,
  hint,
  notComing,
  search,
  onSearch,
  paymentFilter,
  paymentCounts,
  onPaymentFilter,
  onAddPlayer,
  onConfirmAll,
  confirmAllCount,
  confirmingAll,
}) => (
  <section aria-label="Players" className="space-y-3">
    <SectionHeader
      title="Players"
      count={rows.length}
      description={hint}
      action={
        onConfirmAll && confirmAllCount > 0 ? (
          <Button size="sm" variant="tonal" icon={<ShieldCheck />} loading={confirmingAll} onClick={onConfirmAll}>
            Confirm all {confirmAllCount} reported
          </Button>
        ) : onAddPlayer ? (
          <Button size="sm" icon={<UserPlus />} onClick={onAddPlayer}>
            Add player
          </Button>
        ) : undefined
      }
    />

    {(paymentCounts || rows.length >= 6) && (
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        {paymentCounts && (
          <ChoiceChips<PaymentFilter>
            label="Which players"
            className="max-sm:[&>button]:px-2.5"
            options={[
              { value: 'all', label: 'All' },
              { value: 'unpaid', label: 'Unpaid', count: paymentCounts.unpaid },
              { value: 'pending_approval', label: 'Reported', count: paymentCounts.pending },
              { value: 'paid', label: 'Settled', count: paymentCounts.paid },
            ]}
            value={paymentFilter}
            onChange={onPaymentFilter}
          />
        )}
        {rows.length >= 6 && (
          <StyledInput
            icon={<Search className="size-4" />}
            placeholder="Find a player"
            aria-label="Find a player in this session"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onClear={() => onSearch('')}
            containerClassName="w-full sm:w-56 sm:ml-auto"
          />
        )}
      </div>
    )}

    {rows.length === 0 ? (
      <div className="surface">
        <EmptyState size="inline" icon={<Users />} title="Nobody is in yet">
          The first player to join shows up here.
        </EmptyState>
      </div>
    ) : visibleRows.length === 0 ? (
      <div className="surface">
        <EmptyState
          size="inline"
          icon={paymentFilter === 'all' ? <Search /> : <Banknote />}
          title={search.trim() ? `Nobody matches "${search.trim()}"` : 'Nobody in this group'}
          action={
            <Button
              size="sm"
              onClick={() => {
                onPaymentFilter('all');
                onSearch('');
              }}
            >
              Show everyone
            </Button>
          }
        />
      </div>
    ) : (
      <ul className="@container surface overflow-hidden divide-y divide-slate-200/70 dark:divide-white/6">
        <AnimatePresence initial={false} mode="popLayout">
          {visibleRows.map((view) => (
            <RosterRow
              key={view.rsvp.id}
              view={view}
              actions={actionsFor(view)}
              showAttendance={showAttendance}
              spotsLeft={spotsLeft}
              busy={isRowBusy(view)}
              orderKey={visibleRows.map((row) => row.rsvp.id).join()}
            />
          ))}
        </AnimatePresence>
      </ul>
    )}

    {notComing.length > 0 && (
      <p className="px-1 text-xs text-slate-600 dark:text-slate-400">
        Not coming, no charge: {notComing.join(', ')}
      </p>
    )}
  </section>
);
