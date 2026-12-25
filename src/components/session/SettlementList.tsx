import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { SessionRsvp } from '../../types';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { collapse, hapticTap, SPRING } from '../ui/motion';
import { SectionHeader } from '../ui/PageHeader';
import { Tick } from '../ui/Tick';
import { paymentButtonLabel, resolvePaymentTargets } from '../users/paymentSelection';
import type { RosterGroup, RosterRowView } from './rosterRow';
import type { RosterActions } from './SessionRoster';

/** Keeps the amounts in one line whether or not a row has a menu. */
export const MenuSlot: React.FC<{ name: string; items: ActionMenuItem[]; reserve: boolean; busy?: boolean }> = ({
  name,
  items,
  reserve,
  busy,
}) =>
  items.length > 0 ? (
    <ActionMenu label={`More actions for ${name}`} items={items} disabled={busy} className="max-sm:-ml-2" />
  ) : (
    <span aria-hidden="true" className={reserve ? 'size-11 sm:size-8 shrink-0 max-sm:-ml-2' : 'w-1 sm:w-2 shrink-0'} />
  );

export interface ListedRow {
  view: RosterRowView;
  actions: RosterActions;
  menu: ActionMenuItem[];
  busy: boolean;
}

interface BillRowProps extends ListedRow {
  reserveMenu: boolean;
  /** Left out when the row cannot be ticked. */
  pick?: { on: boolean; disabled: boolean; onToggle: () => void };
  /** Money already in shows a tick where the open bills have a ring. */
  ticks: boolean;
}

/**
 * One player on a final split. Every row has the same columns, whatever it says: tick or picture, who, the
 * state, the amount and the menu. On a narrow list the state sits under the amount instead of beside it.
 */
const BillRow: React.FC<BillRowProps> = ({ view, actions, menu, busy, reserveMenu, pick, ticks }) => {
  const { rsvp, status, detail } = view;
  const settleAdjustment = view.adjustment?.kind ? actions.onSettleAdjustment : undefined;
  const settled = view.group === 'settled';
  // Who they came with, then how it was paid: two thoughts, two lines
  const notes = [[view.outcome, view.about].filter(Boolean).join(', '), detail?.label].filter(Boolean);
  const muted = settled && (status?.label === 'Covered' || status?.label === 'Waived');

  const content = (
    <>
      {ticks && (pick || settled) && <Tick state={pick ? (pick.on ? 'picked' : 'open') : 'paid'} />}
      <Avatar
        name={rsvp.playerName}
        seed={rsvp.playerId}
        className={ticks && (pick || settled) ? 'hidden! @[34rem]:inline-flex!' : ''}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900 dark:text-white break-words">
          {rsvp.playerName} {view.isSelf && <Badge inLine>You</Badge>}
        </span>
        {notes.map((note) => (
          <span key={note} className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400 text-pretty">
            {note}
          </span>
        ))}
      </span>
      <span className="shrink-0 flex flex-col items-end gap-1 @[34rem]:flex-row-reverse @[34rem]:items-center @[34rem]:gap-3">
        <span
          className={`min-w-20 text-right font-mono text-base ${
            muted ? 'font-medium text-slate-500 dark:text-slate-400' : 'font-bold text-slate-900 dark:text-white'
          }`}
        >
          {view.shareLabel}
        </span>
        {status && (
          <Badge tone={status.tone} className="min-w-20 justify-center">
            {status.label}
          </Badge>
        )}
      </span>
    </>
  );
  const row = 'min-w-0 flex-1 min-h-16 py-3 flex items-center gap-2 min-[20rem]:gap-2.5 sm:gap-3 text-left';

  return (
    <motion.li
      variants={collapse}
      initial={false}
      animate="open"
      exit="closed"
      className="group/row overflow-hidden"
    >
      <div className="flex items-center gap-1 sm:gap-2 pl-3 min-[20rem]:pl-4 pr-2 sm:pl-5 sm:pr-3 border-t border-slate-200/70 dark:border-white/6 group-first/row:border-t-0">
        {pick ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={pick.on}
            disabled={pick.disabled}
            onClick={pick.onToggle}
            className={`${row} rounded-lg cursor-pointer select-none disabled:cursor-default focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-emerald-500/35`}
          >
            {content}
          </button>
        ) : (
          <div className={row}>{content}</div>
        )}
        <MenuSlot name={rsvp.playerName} items={menu} reserve={reserveMenu} busy={busy} />
      </div>
      {settleAdjustment && (
        <div className="flex justify-end pb-3 px-4 sm:px-5 -mt-1">
          <Button size="sm" icon={<Check />} loading={busy} onClick={() => settleAdjustment(rsvp)}>
            {view.adjustment?.kind === 'due' ? 'Mark as collected' : 'Mark as refunded'}
          </Button>
        </div>
      )}
    </motion.li>
  );
};

const GROUPS: { id: RosterGroup; title: string }[] = [
  { id: 'changed', title: 'Share changed after paying' },
  { id: 'reported', title: 'Reported as paid' },
  { id: 'unpaid', title: 'Unpaid' },
  { id: 'settled', title: 'Settled' },
];

/** How long the button says what was received before it offers the next bills. */
const RECEIVED_MS = 1400;

interface SettlementListProps {
  rows: ListedRow[];
  /** Grouped by what is left to do, for whoever collects. Otherwise one plain list. */
  sorted: boolean;
  /** A search hides some players, so the button never says "all". */
  partial: boolean;
  reserveMenu: boolean;
  money: (amount: number) => string;
  onReceive?: (rsvps: SessionRsvp[]) => Promise<boolean>;
}

/** The players of a final split. Ticked bills are settled by the one button under them, as in the club ledger. */
export const SettlementList: React.FC<SettlementListProps> = ({
  rows,
  sorted,
  partial,
  reserveMenu,
  money,
  onReceive,
}) => {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** What is being saved. The bills move to Settled at once, so the button keeps its own words. */
  const [saving, setSaving] = useState<{ label: string; amount: string } | null>(null);
  /** Shown for a moment after a save, so a second tap cannot settle the next bills. */
  const [received, setReceived] = useState<string | null>(null);
  const busy = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!sorted) {
    return (
      <ul className="@container surface overflow-hidden">
        {rows.map((row) => (
          <BillRow key={row.view.rsvp.id} {...row} reserveMenu={reserveMenu} ticks={false} />
        ))}
      </ul>
    );
  }

  const open = rows.filter((row) => row.actions.canReceive).map((row) => row.view);
  const found = resolvePaymentTargets(open, picked);
  const targets = { ...found, everything: found.everything && !partial };
  // One open bill needs no picking: the button is already about it.
  const canPick = Boolean(onReceive) && open.length > 1;

  const toggle = (id: string) => {
    hapticTap();
    setReceived(null);
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const settle = async () => {
    if (!onReceive || busy.current || targets.bills.length === 0) return;
    busy.current = true;
    const amount = money(targets.total);
    setSaving({ label: 'Saving', amount });
    try {
      if (!(await onReceive(targets.bills.map((bill) => bill.rsvp)))) return;
      setPicked(new Set());
      hapticTap([10, 40, 14]);
      setReceived(`${amount} received`);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setReceived(null), RECEIVED_MS);
    } finally {
      busy.current = false;
      setSaving(null);
    }
  };

  const describe = (id: RosterGroup): string | undefined =>
    id === 'changed'
      ? 'Settle the difference with them, then mark it here.'
      : id === 'reported'
        ? 'Check it arrived, then confirm.'
        : id === 'unpaid' && canPick && picked.size === 0
          ? 'Tick who has paid, or settle them all below.'
          : undefined;

  const group = ({ id, title }: (typeof GROUPS)[number]) => {
    const members = rows.filter((row) => row.view.group === id);
    const unticked = members.filter((row) => row.actions.canReceive && !picked.has(row.view.rsvp.id));
    // Confirming what was reported is one tap away, without touching the unpaid ones
    const offersAll = id === 'reported' && canPick && unticked.length > 1 && unticked.length < open.length;
    return (
      // Folds away as one piece when its last row is settled
      <AnimatePresence initial={false} key={id}>
        {members.length > 0 && (
          <motion.div
            key={id}
            role="group"
            aria-label={title}
            variants={collapse}
            initial="closed"
            animate="open"
            exit="closed"
            className="overflow-hidden"
          >
            <SectionHeader
              as="h3"
              title={title}
              count={members.length}
              description={describe(id)}
              action={
                offersAll && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="-mr-3"
                    disabled={saving !== null}
                    onClick={() => setPicked(new Set([...picked, ...unticked.map((row) => row.view.rsvp.id)]))}
                  >
                    Tick all {unticked.length}
                  </Button>
                )
              }
              className="px-4 sm:px-5 pt-4 pb-1"
            />
            <ul>
              <AnimatePresence initial={false}>
                {members.map((row) => {
                  const rowId = row.view.rsvp.id;
                  return (
                    <BillRow
                      key={rowId}
                      {...row}
                      reserveMenu={reserveMenu}
                      ticks={Boolean(onReceive)}
                      pick={
                        canPick && row.actions.canReceive
                          ? { on: picked.has(rowId), disabled: saving !== null, onToggle: () => toggle(rowId) }
                          : undefined
                      }
                    />
                  );
                })}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    );
  };

  const [settledGroup] = GROUPS.slice(-1);
  const hasOpen = rows.some((row) => row.view.group !== 'settled');
  return (
    <div className="space-y-3">
      {(hasOpen || saving || received) && (
        <div className="@container surface overflow-hidden">
          {GROUPS.slice(0, -1).map(group)}
          {onReceive && (open.length > 0 || saving || received) && (
            <div className="p-4 sm:px-5 border-t border-slate-200/70 dark:border-white/6">
              {received && !saving ? (
                <p
                  role="status"
                  className="w-full h-12 sm:h-11 flex items-center justify-center gap-2 rounded-xl bg-emerald-100 dark:bg-emerald-400/14 text-sm font-semibold text-emerald-900 dark:text-emerald-200"
                >
                  <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={SPRING.pop} aria-hidden="true">
                    <Check className="size-[18px]" strokeWidth={2.5} />
                  </motion.span>
                  {received}
                </p>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  className="max-[20rem]:px-1!"
                  loading={saving !== null}
                  onClick={() => void settle()}
                >
                  {saving?.label ?? paymentButtonLabel(targets)}
                  <span className="font-mono opacity-85">{saving?.amount ?? money(targets.total)}</span>
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      {rows.some((row) => row.view.group === 'settled') && (
        <div className="@container surface overflow-hidden">{group(settledGroup)}</div>
      )}
    </div>
  );
};
