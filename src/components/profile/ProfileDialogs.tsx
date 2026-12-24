import React from 'react';
import { ConfirmModal } from '../ui/FormControls';
import { plural, sessionDayLabel } from './profileFormat';
import type { PendingLeave } from './UpcomingSessions';

const Strong: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong className="font-semibold">{children}</strong>
);

interface LeaveSessionDialogProps {
  pending: PendingLeave | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

/** Spells out what leaving costs before it happens. */
export const LeaveSessionDialog: React.FC<LeaveSessionDialogProps> = ({ pending, onCancel, onConfirm }) => (
  <ConfirmModal
    open={Boolean(pending)}
    title={pending ? `Leave ${pending.session.title}?` : ''}
    description={
      pending &&
      (pending.isPenaltyWindow ? (
        <p>
          The free cancellation time has passed, so <Strong>{pending.penaltyPercent}% of your share</Strong> is still
          charged for {sessionDayLabel(pending.session.sessionDate)}. You can’t rejoin after cancelling late.
        </p>
      ) : (
        <p>
          Your spot on{' '}
          <Strong>
            {sessionDayLabel(pending.session.sessionDate)}, {pending.session.startTime}–{pending.session.endTime}
          </Strong>{' '}
          opens up for someone else. Leaving now is free.
        </p>
      ))
    }
    cancelLabel="Stay in"
    confirmLabel={pending?.isPenaltyWindow ? `Leave (${pending.penaltyPercent}% fee)` : 'Leave session'}
    variant={pending?.isPenaltyWindow ? 'warning' : 'danger'}
    onCancel={onCancel}
    onConfirm={onConfirm}
  />
);

interface PaidAllDialogProps {
  open: boolean;
  clubName: string;
  amount: string;
  sessionCount: number;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export const PaidAllDialog: React.FC<PaidAllDialogProps> = ({
  open,
  clubName,
  amount,
  sessionCount,
  onCancel,
  onConfirm,
}) => (
  <ConfirmModal
    open={open}
    title={`Tell ${clubName} you’ve paid?`}
    description={
      <p>
        We’ll let the club know you’ve sent <Strong>{amount}</Strong> for {plural(sessionCount, 'session')}. It shows
        as being checked until they confirm it.
      </p>
    }
    cancelLabel="Not yet"
    confirmLabel={`I’ve paid ${amount}`}
    onCancel={onCancel}
    onConfirm={onConfirm}
  />
);

interface WaiverDialogProps {
  open: boolean;
  isWaived: boolean;
  playerName: string;
  clubName: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const WaiverDialog: React.FC<WaiverDialogProps> = ({
  open,
  isWaived,
  playerName,
  clubName,
  onCancel,
  onConfirm,
}) => (
  <ConfirmModal
    open={open}
    title={isWaived ? `Stop waiving fees for ${playerName}?` : `Waive all fees for ${playerName}?`}
    description={
      isWaived ? (
        <p>
          Sessions finalized in <Strong>{clubName}</Strong> from now on will be billed as normal.
        </p>
      ) : (
        <p>
          Anything unpaid now and every future session in <Strong>{clubName}</Strong> will cost {playerName} nothing.
        </p>
      )
    }
    confirmLabel={isWaived ? 'Stop waiving fees' : 'Waive all fees'}
    variant={isWaived ? 'warning' : 'primary'}
    onCancel={onCancel}
    onConfirm={onConfirm}
  />
);
