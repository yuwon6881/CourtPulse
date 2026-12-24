import React from 'react';
import type { BadmintonMatch, Club, Session, SessionRsvp } from '../../types';
import {
  checkSessionFeeInputs,
  computeSessionSplitDetails,
  type evaluateTapOutWindow,
  formatClubCurrency,
  formatMatchSideLabel,
  getRsvpGuestCount,
  getSessionDateDisplay,
} from '../../utils/badmintonLogic';
import { formatClubInstant } from '../../utils/clubTime';
import type { SessionCostDraft } from '../../utils/sessionFlowHelpers';
import { ConfirmModal } from '../ui/FormControls';

interface ConfirmProps {
  open: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

const Copy: React.FC<{ error?: string | null; children: React.ReactNode }> = ({ error, children }) => (
  <div className="space-y-2.5">
    {children}
    {error && (
      <p role="alert" className="font-semibold text-rose-700 dark:text-rose-400">
        {error}
      </p>
    )}
  </div>
);

const when = (session: Session) => getSessionDateDisplay(session.sessionDate).compactLabel;

interface LeaveConfirmProps extends ConfirmProps {
  session: Session;
  policy: ReturnType<typeof evaluateTapOutWindow>;
  clubTimeZone: string;
}

export const LeaveConfirm: React.FC<LeaveConfirmProps> = ({ session, policy, clubTimeZone, error, ...modal }) => (
  <ConfirmModal
    {...modal}
    title={policy.isPenaltyWindow ? `Leave late, with a ${policy.penaltyPercent}% fee?` : 'Leave this session?'}
    description={
      <Copy error={error}>
        <p>
          <strong>{session.title}</strong> on {when(session)}, {session.startTime}–{session.endTime}.
        </p>
        {policy.isPenaltyWindow ? (
          <p className="font-medium text-amber-800 dark:text-amber-300">
            Free cancelling has ended. You will still pay {policy.penaltyPercent}% of your share when the host
            finalizes the split, unless you rejoin before the start.
            {policy.lockDeadlineMs !== null &&
              ` After ${formatClubInstant(policy.lockDeadlineMs, clubTimeZone)} you can no longer cancel.`}
          </p>
        ) : (
          <p>
            Your spot opens up for someone else, at no charge.
            {policy.freeDeadlineMs !== null &&
              ` Cancelling is free until ${formatClubInstant(
                Math.min(policy.freeDeadlineMs, policy.lockDeadlineMs ?? policy.freeDeadlineMs),
                clubTimeZone
              )}.`}
          </p>
        )}
      </Copy>
    }
    cancelLabel="Stay in"
    confirmLabel={policy.isPenaltyWindow ? 'Leave and pay the fee' : 'Leave session'}
    variant={policy.isPenaltyWindow ? 'warning' : 'danger'}
  />
);

interface FinalizeConfirmProps extends ConfirmProps {
  session: Session;
  club: Club;
  rsvps: SessionRsvp[];
  draft: SessionCostDraft;
  isCompleted: boolean;
  acknowledged: boolean;
  onAcknowledge: (value: boolean) => void;
}

export const FinalizeConfirm: React.FC<FinalizeConfirmProps> = ({
  session,
  club,
  rsvps,
  draft,
  isCompleted,
  acknowledged,
  onAcknowledge,
  error,
  ...modal
}) => {
  const money = (amount: number) => formatClubCurrency(amount, club);
  const fees = checkSessionFeeInputs(draft.courtFee, draft.shuttlesUsed, draft.shuttleUnitCost);
  // Cost nobody would be charged for (e.g. nobody marked present) is flagged, never finalized silently.
  const split = computeSessionSplitDetails(fees.courtFee, fees.shuttleFee, rsvps, club.noShowFeePercent, {
    clubOwnerPlayerId: club.clubOwnerPlayerId,
    excludeOwnerFromBilling: club.excludeOwnerFromBilling,
  });
  const shares = Array.from(split.splits.values())
    .map((entry) => entry.feeShare)
    .filter((amount) => amount > 0);

  return (
    <ConfirmModal
      {...modal}
      title={isCompleted ? 'Recalculate the split?' : 'Finalize the split?'}
      description={
        <Copy error={error}>
          <div className="inset-panel px-4 py-3 text-slate-900 dark:text-white">
            <p className="font-score text-4xl leading-none">{money(fees.courtFee + fees.shuttleFee)}</p>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Court {money(fees.courtFee)}, {fees.shuttlesUsed} {fees.shuttlesUsed === 1 ? 'shuttle' : 'shuttles'}{' '}
              {money(fees.shuttleFee)}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {shares.length} {shares.length === 1 ? 'player is' : 'players are'} billed
              {shares.length > 0 && `, about ${money(shares[0])} each`}
            </p>
          </div>
          <p>
            {isCompleted
              ? 'Players who already paid keep their payment. If their share changes you will see what to collect or refund.'
              : 'This locks attendance and tells each player what they owe. Passes, credit and waivers are used first.'}
          </p>
          {fees.notice && <p className="font-medium text-amber-800 dark:text-amber-300">{fees.notice}</p>}
          {!fees.ok && (
            <p role="alert" className="font-semibold text-rose-700 dark:text-rose-400">
              {fees.error}
            </p>
          )}
          {fees.ok && split.hasUnallocated && (
            <label className="flex items-start gap-2.5 rounded-xl bg-amber-100/80 dark:bg-amber-400/10 px-3.5 py-3 font-medium text-amber-950 dark:text-amber-100 cursor-pointer">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => onAcknowledge(e.target.checked)}
                className="mt-0.5 size-4 accent-emerald-600 shrink-0"
              />
              <span>
                Nobody pays {money(split.unallocatedAmount)} of this, because nobody billable is marked present.
                Finalize anyway.
              </span>
            </label>
          )}
          <p className="sr-only">
            {session.title}, {when(session)}
          </p>
        </Copy>
      }
      confirmLabel={isCompleted ? 'Recalculate split' : 'Finalize split'}
      variant="primary"
    />
  );
};

export const ReopenConfirm: React.FC<ConfirmProps & { session: Session }> = ({ session, error, ...modal }) => (
  <ConfirmModal
    {...modal}
    title="Reopen the split?"
    description={
      <Copy error={error}>
        <p>
          You can change attendance and costs for <strong>{session.title}</strong> ({when(session)}) again.
        </p>
        <p>
          Passes and credit used for it go back to their owners until you finalize again. Payments already made or
          reported stay; if a share changes you will see what to collect or refund.
        </p>
      </Copy>
    }
    confirmLabel="Reopen split"
    variant="warning"
  />
);

export const DeleteSessionConfirm: React.FC<ConfirmProps & { session: Session; past: boolean }> = ({
  session,
  past,
  error,
  ...modal
}) => (
  <ConfirmModal
    {...modal}
    title={past ? 'Remove this session from history?' : 'Delete this session?'}
    description={
      <Copy error={error}>
        <p>
          <strong>{session.title}</strong> on {when(session)} goes for good, with everyone's answers and every match
          logged in it.
        </p>
        <p>Ratings and passes it affected are rolled back.</p>
      </Copy>
    }
    confirmLabel={past ? 'Remove session' : 'Delete session'}
    variant="danger"
  />
);

export const DeleteMatchConfirm: React.FC<Omit<ConfirmProps, 'open'> & { match: BadmintonMatch | null }> = ({
  match,
  error,
  ...modal
}) => (
  <ConfirmModal
    {...modal}
    open={Boolean(match)}
    title="Delete this match?"
    description={
      <Copy error={error}>
        {match && (
          <p>
            <strong>
              {formatMatchSideLabel(match, 'A')} {match.scoreTeamA}–{match.scoreTeamB} {formatMatchSideLabel(match, 'B')}
            </strong>
          </p>
        )}
        <p>It comes out of each player's record, points and rating.</p>
      </Copy>
    }
    confirmLabel="Delete match"
    variant="danger"
  />
);

/** A row action on the roster that needs a second look before it happens. */
export type RosterConfirm = {
  kind: 'not_received' | 'waive' | 'no_show' | 'remove';
  rsvp: SessionRsvp;
};

interface RosterConfirmDialogProps {
  pending: RosterConfirm | null;
  session: Session;
  club: Club;
  onCancel: () => void;
  onConfirm: (pending: RosterConfirm) => Promise<void>;
}

export const RosterConfirmDialog: React.FC<RosterConfirmDialogProps> = ({
  pending,
  session,
  club,
  onCancel,
  onConfirm,
}) => {
  const name = pending?.rsvp.playerName ?? '';
  const share = formatClubCurrency(pending?.rsvp.feeShare ?? 0, club);
  const guests = pending ? getRsvpGuestCount(pending.rsvp) : 0;

  const copy = {
    not_received: {
      title: 'Payment not received?',
      body: (
        <>
          <strong>{name}</strong>&rsquo;s {share} goes back to unpaid, and they are asked to check it and send it again.
        </>
      ),
      confirm: 'Mark not received',
      variant: 'danger' as const,
    },
    waive: {
      title: `Waive the fee for ${name}?`,
      body: (
        <>
          Their {share} share of <strong>{session.title}</strong> is marked as settled and they owe nothing.
        </>
      ),
      confirm: 'Waive fee',
      variant: 'warning' as const,
    },
    no_show: {
      title: `Mark ${name} as a no-show?`,
      body: (
        <>
          Under your club&rsquo;s rules a no-show pays <strong>{club.noShowFeePercent}%</strong> of a share.
        </>
      ),
      confirm: 'Mark no-show',
      variant: 'warning' as const,
    },
    remove: {
      title: `Remove ${name}?`,
      body: (
        <>
          <strong>{name}</strong>
          {guests > 0 ? ` and their ${guests === 1 ? 'guest' : `${guests} guests`}` : ''} come off{' '}
          <strong>{session.title}</strong> without any charge, and the spot opens up. They can sign up again while it
          is still open.
        </>
      ),
      confirm: 'Remove player',
      variant: 'danger' as const,
    },
  }[pending?.kind ?? 'remove'];

  return (
    <ConfirmModal
      open={Boolean(pending)}
      title={copy.title}
      description={<p>{copy.body}</p>}
      confirmLabel={copy.confirm}
      variant={copy.variant}
      onCancel={onCancel}
      onConfirm={async () => {
        if (pending) await onConfirm(pending);
      }}
    />
  );
};
