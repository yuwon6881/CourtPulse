import React from 'react';
import {
  Coins,
  Gift,
  Pencil,
  Search,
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
import { EmptyState } from '../ui/EmptyState';
import { SegmentedControl, StyledInput } from '../ui/FormControls';
import { EASE_OUT } from '../ui/motion';
import { SectionHeader } from '../ui/PageHeader';
import type { RosterRowView, RowTone } from './rosterRow';
import { MenuSlot, SettlementList } from './SettlementList';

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
  /** The row can be marked as paid: it gets a tick, and the button under the open bills settles it. */
  canReceive?: boolean;
  onNotReceived?: (rsvp: SessionRsvp) => void;
  onPartPayment?: (rsvp: SessionRsvp) => void;
  onWaive?: (rsvp: SessionRsvp) => void;
  onEditAmount?: (rsvp: SessionRsvp) => void;
  onSettleAdjustment?: (rsvp: SessionRsvp) => void;
}

/** Everything behind a row's "more" button. */
function rosterMenu(
  view: RosterRowView,
  actions: RosterActions,
  { showAttendance, spotsLeft, busy }: { showAttendance: boolean; spotsLeft: number; busy: boolean }
): ActionMenuItem[] {
  const { rsvp, guests } = view;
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
  return menu;
}

interface RosterRowProps {
  view: RosterRowView;
  actions: RosterActions;
  /** Once play has started attendance is a visible switch; before that it is tucked into the menu. */
  showAttendance: boolean;
  busy: boolean;
  /** Changes when rows join, leave or move. */
  orderKey: string;
  menu: ActionMenuItem[];
  /** Another row has a menu, so this one leaves its room. */
  reserveMenu: boolean;
}

/** One player while the split is open: their estimate and, once play has begun, whether they turned up. */
const RosterRow: React.FC<RosterRowProps> = ({ view, actions, showAttendance, busy, orderKey, menu, reserveMenu }) => {
  const { rsvp, isSelf, status, detail } = view;
  const noShow = rsvp.attendanceOutcome === 'no_show';
  const notes = [view.outcome, view.about].filter(Boolean).join(', ');

  const action =
    actions.onMarkAttendance && showAttendance ? (
      <SegmentedControl
        size="sm"
        fullWidth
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
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 min-[22.5rem]:gap-x-2.5 sm:gap-x-3 gap-y-2.5 py-3 pl-3 min-[22.5rem]:pl-4 pr-2 sm:pl-5 sm:pr-3 min-h-16 ${
        action ? '@[34rem]:grid-cols-[auto_minmax(0,1fr)_11rem_auto_auto]' : ''
      }`}
    >
      <Avatar name={rsvp.playerName} seed={rsvp.playerId} className={`max-[20rem]:size-8! ${noShow ? 'opacity-50' : ''}`} />
      <div className="min-w-0">
        <p
          className={`text-sm font-semibold break-words ${
            noShow ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'
          }`}
        >
          {rsvp.playerName} {isSelf && <Badge inLine>You</Badge>}
        </p>
        {notes && <p className="mt-0.5 text-2xs text-slate-600 dark:text-slate-400">{notes}</p>}
        {detail && <p className={`mt-0.5 text-2xs font-medium ${TONE_TEXT[detail.tone]}`}>{detail.label}</p>}
      </div>

      {action && (
        <div className="min-w-0 col-start-2 -col-end-1 row-start-2 pr-2 @[34rem]:col-auto @[34rem]:row-auto @[34rem]:pr-0">
          {action}
        </div>
      )}

      <div className="text-right @[34rem]:min-w-24">
        <p
          className={`font-semibold font-mono text-slate-900 dark:text-white ${
            view.shareLabel.length > 8 ? 'text-sm @[34rem]:text-base' : 'text-base'
          }`}
        >
          {view.shareLabel}
        </p>
        {status && (
          <p className={`text-2xs font-semibold whitespace-nowrap ${TONE_TEXT[status.tone]}`}>{status.label}</p>
        )}
      </div>
      <MenuSlot name={rsvp.playerName} items={menu} reserve={reserveMenu} busy={busy} />
    </motion.li>
  );
};

interface SessionRosterProps {
  rows: RosterRowView[];
  /** Rows left after the search. */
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
  /** The split is final. */
  isFinal: boolean;
  /** The viewer collects the money: a final split is sorted by what is left to do. */
  sorted: boolean;
  money: (amount: number) => string;
  onAddPlayer?: () => void;
  /** Marks these bills as paid; resolves to whether it was saved. A failure has already been reported. */
  onReceive?: (rsvps: SessionRsvp[]) => Promise<boolean>;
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
  isFinal,
  sorted,
  money,
  onAddPlayer,
  onReceive,
}) => {
  const listed = visibleRows.map((view) => {
    const actions = actionsFor(view);
    const busy = isRowBusy(view);
    return { view, actions, busy, menu: rosterMenu(view, actions, { showAttendance, spotsLeft, busy }) };
  });
  const reserveMenu = listed.some((row) => row.menu.length > 0);
  const orderKey = visibleRows.map((row) => row.rsvp.id).join();

  return (
    <section aria-label="Players" className="space-y-3">
      <div className={`flex flex-wrap ${hint ? 'items-end' : 'items-center'} justify-between gap-x-4 gap-y-3`}>
        <SectionHeader title="Players" count={rows.length} description={hint} className="min-w-0 flex-1 basis-40" />
        {onAddPlayer && (
          <Button size="sm" icon={<UserPlus />} className="sm:order-last" onClick={onAddPlayer}>
            Add player
          </Button>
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
            icon={<Search />}
            title={`Nobody matches "${search.trim()}"`}
            action={
              <Button size="sm" onClick={() => onSearch('')}>
                Show everyone
              </Button>
            }
          />
        </div>
      ) : isFinal ? (
        <SettlementList
          rows={listed}
          sorted={sorted}
          partial={visibleRows.length < rows.length}
          reserveMenu={reserveMenu}
          money={money}
          onReceive={onReceive}
        />
      ) : (
        <ul className="@container surface overflow-hidden divide-y divide-slate-200/70 dark:divide-white/6">
          <AnimatePresence initial={false} mode="popLayout">
            {listed.map((row) => (
              <RosterRow
                key={row.view.rsvp.id}
                {...row}
                showAttendance={showAttendance}
                orderKey={orderKey}
                reserveMenu={reserveMenu}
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
};
