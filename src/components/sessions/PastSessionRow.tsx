import React from 'react';
import { Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import type { BadmintonMatch, Club, Player, Session, SessionRsvp } from '../../types';
import {
  formatClubCurrency,
  getPlayerSideInMatch,
  getSessionDateDisplay,
  getSessionGoingHeadcount,
  isPlayerInMatch,
} from '../../utils/badmintonLogic';
import {
  buildSessionCostDraft,
  computeSessionCollectionSummary,
  computeSessionCostDisplayTotals,
  isClubMatchHistoryAndStandingsEnabled,
} from '../../utils/sessionFlowHelpers';
import { describeWalletPaidMethod } from '../../utils/walletPreview';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { BadmintonMatchIcon } from '../ui/BadmintonIcons';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DateBlock } from '../ui/DateBlock';
import { EASE_OUT } from '../ui/motion';

interface PastSessionRowProps {
  session: Session;
  club: Club;
  rsvps: SessionRsvp[];
  matches: BadmintonMatch[];
  activePlayer: Player | null;
  canManage: boolean;
  showClubName: boolean;
  /** Shuttles assumed from recent sessions until the host enters the real count. */
  estimatedShuttles: number;
  onOpen: () => void;
  onPay: () => void;
  onOpenMatches: () => void;
  onRemove?: () => void;
}

interface MoneyLine {
  amount: string;
  badge?: { tone: BadgeTone; label: string };
  note?: string;
}

export const PastSessionRow: React.FC<PastSessionRowProps> = ({
  session,
  club,
  rsvps,
  matches,
  activePlayer,
  canManage,
  showClubName,
  estimatedShuttles,
  onOpen,
  onPay,
  onOpenMatches,
  onRemove,
}) => {
  const money = (value: number) => formatClubCurrency(value, club);
  const date = getSessionDateDisplay(session.sessionDate);
  const headcount = getSessionGoingHeadcount(rsvps);
  const mine = activePlayer ? rsvps.find((r) => r.playerId === activePlayer.id) : undefined;
  const played = Boolean(mine && (mine.status === 'going' || mine.status === 'late_out'));
  const matchesEnabled = isClubMatchHistoryAndStandingsEnabled(club);

  const myMatches = activePlayer ? matches.filter((m) => isPlayerInMatch(m, activePlayer.id)) : [];
  const myWins = activePlayer
    ? myMatches.filter((m) => getPlayerSideInMatch(m, activePlayer.id) === m.winnerSide).length
    : 0;

  // Same figures the session page shows: before finalizing, an unentered shuttle count is an estimate.
  const total = computeSessionCostDisplayTotals(
    session,
    buildSessionCostDraft(session, estimatedShuttles)
  ).summaryTotalFee;
  const finalized = session.feeSplitFinalized;
  const collection = computeSessionCollectionSummary(session, rsvps, club);
  const isClubOwner = Boolean(activePlayer) && club.clubOwnerPlayerId === activePlayer?.id;

  const myShare = (): MoneyLine | null => {
    if (!played || !mine) return null;
    if (!finalized) {
      return {
        amount: total > 0 && headcount > 0 ? `About ${money(total / headcount)}` : 'Not split yet',
        note: `Waiting for ${club.clubOwnerName || 'the host'} to split the cost`,
      };
    }
    if (isClubOwner) {
      return { amount: money(club.excludeOwnerFromBilling ? 0 : mine.feeShare), note: 'You host this club' };
    }
    const paid = mine.paidStatus === 'paid';
    const pending = mine.paidStatus === 'pending_approval';
    return {
      amount: money(mine.feeShare),
      badge: paid
        ? { tone: 'brand', label: 'Paid' }
        : pending
        ? { tone: 'info', label: 'Being confirmed' }
        : { tone: 'warning', label: 'Unpaid' },
      note:
        mine.penaltyPercentApplied < 100 && mine.penaltyPercentApplied > 0
          ? `${mine.penaltyPercentApplied}% late-cancel share`
          : paid && mine.paidMethod && mine.paidMethod !== 'pending'
          ? describeWalletPaidMethod(mine.paidMethod, money)
          : paid
          ? undefined
          : `Pay ${club.clubOwnerName || 'the club owner'}`,
    };
  };

  const showCollection = canManage && finalized;
  const share = showCollection ? null : myShare();
  const owes = Boolean(
    share && finalized && !isClubOwner && mine?.paidStatus === 'unpaid' && mine.feeShare > 0
  );
  const outcome = !mine
    ? canManage
      ? null
      : "Didn't join"
    : mine.attendanceOutcome === 'no_show'
    ? 'No-show'
    : mine.status === 'late_out'
    ? 'Left late'
    : played
    ? null
    : "Didn't join";

  const facts = [
    `${headcount} ${headcount === 1 ? 'player' : 'players'}`,
    total > 0 ? `${finalized ? '' : 'about '}${money(total)} total` : null,
  ].filter(Boolean);

  const menu: ActionMenuItem[] = [];
  if (matchesEnabled) {
    menu.push({
      label: matches.length > 0 ? `Matches (${matches.length})` : 'Matches',
      icon: <BadmintonMatchIcon />,
      onSelect: onOpenMatches,
    });
  }
  if (onRemove) {
    menu.push({ label: 'Remove from history', icon: <Trash2 />, tone: 'danger', onSelect: onRemove });
  }

  return (
    <li className="relative px-4 sm:px-5 py-4 flex gap-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/3">
      <DateBlock
        weekday={date.weekdayShort}
        day={date.dayNum}
        month={date.monthShort}
        label={date.fullLabel}
      />
      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-x-5 gap-y-3">
        <div className="min-w-0 flex-1 max-sm:pr-9">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white break-words">
            <button
              type="button"
              onClick={onOpen}
              className="text-left cursor-pointer focus:outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-inset focus-visible:after:ring-emerald-500/40"
            >
              {session.title}
            </button>
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 break-words">
            {session.venue}
            {showClubName ? `, ${club.name}` : ''}
          </p>
          <p className="mt-0.5 text-2xs font-mono text-slate-500 dark:text-slate-400">
            {session.startTime}–{session.endTime}, {facts.join(', ')}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 empty:hidden">
            {outcome && <Badge tone={mine?.attendanceOutcome === 'no_show' ? 'danger' : 'neutral'}>{outcome}</Badge>}
            {matchesEnabled && played && myMatches.length > 0 && (
              <Badge>
                Won {myWins} of {myMatches.length}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-3 gap-y-2 sm:shrink-0">
          {showCollection ? (
            <div className="w-full sm:w-40">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white font-mono">
                  {collection.isAllSettled
                    ? 'All paid'
                    : `${collection.paidCount} of ${collection.totalBillable} paid`}
                </span>
                {collection.unpaidAmount > 0 && (
                  <span className="font-semibold font-mono text-amber-700 dark:text-amber-400">
                    {money(collection.unpaidAmount)} due
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700/80" aria-hidden="true">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${collection.collectionPercent}%` }}
                  transition={{ duration: 0.6, ease: EASE_OUT }}
                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                />
              </div>
              {collection.pendingCount > 0 && (
                <p className="mt-1.5 text-2xs font-semibold text-blue-700 dark:text-blue-300">
                  {collection.pendingCount} to confirm
                </p>
              )}
            </div>
          ) : (
            share &&
            !(canManage && !finalized) && (
              <div className="sm:text-right">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:justify-end">
                  <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">{share.amount}</span>
                  {share.badge && <Badge tone={share.badge.tone}>{share.badge.label}</Badge>}
                </p>
                {share.note && (
                  <p className="mt-0.5 text-2xs text-slate-500 dark:text-slate-400">{share.note}</p>
                )}
              </div>
            )
          )}
          {canManage && !finalized && (
            <>
              <p className="sm:hidden text-xs text-slate-600 dark:text-slate-400">Cost not split yet</p>
              <Button variant="tonal" size="sm" onClick={onOpen} className="relative z-10 shrink-0">
                Finalize split
              </Button>
            </>
          )}
          {owes && (
            <Button variant="tonal" size="sm" onClick={onPay} className="relative z-10 shrink-0">
              Pay now
            </Button>
          )}
        </div>
      </div>
      {menu.length > 0 && (
        <ActionMenu
          label={`More actions for ${session.title}`}
          items={menu}
          className="z-10 self-start sm:self-center max-sm:absolute max-sm:top-2 max-sm:right-1.5 sm:-mr-1.5"
        />
      )}
    </li>
  );
};
