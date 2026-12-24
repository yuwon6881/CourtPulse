import React from 'react';
import type { Club, Player, SessionRsvp } from '../../types';
import { ConfirmModal } from '../ui/FormControls';

/** The step waiting for a yes, with whatever it applies to. */
export type PendingConfirm =
  | { kind: 'delete' }
  | { kind: 'rejectAll' }
  | { kind: 'resetCredit' }
  | { kind: 'rejectBill'; rsvp: SessionRsvp }
  | { kind: 'removeFromClub'; club: Club };

interface MemberConfirmProps {
  pending: PendingConfirm | null;
  player?: Player;
  /** The club whose ledger is open. */
  ledgerClub?: Club;
  creditBalance: number;
  money: (amount: number) => string;
  onCancel: () => void;
  onConfirm: (pending: PendingConfirm) => void | Promise<void>;
}

const Strong: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong className="font-semibold">{children}</strong>
);

/** Every "are you sure?" the member dialog can ask. */
export const MemberConfirm: React.FC<MemberConfirmProps> = ({
  pending,
  player,
  ledgerClub,
  creditBalance,
  money,
  onCancel,
  onConfirm,
}) => {
  const name = player?.name ?? 'this member';
  const copy = (): {
    title: string;
    body: React.ReactNode;
    action: string;
    variant: 'danger' | 'warning';
  } => {
    switch (pending?.kind) {
      case 'delete':
        return {
          title: `Delete ${name}?`,
          body: (
            <>
              Their account ({player?.playerTag}) goes for good, along with their place in every club. This can’t be
              undone.
            </>
          ),
          action: 'Delete account',
          variant: 'danger',
        };
      case 'rejectAll':
        return {
          title: 'None of these arrived?',
          body: (
            <>
              Every payment <Strong>{name}</Strong> reported in <Strong>{ledgerClub?.name}</Strong> goes back to unpaid.
            </>
          ),
          action: 'Mark as unpaid',
          variant: 'danger',
        };
      case 'rejectBill':
        return {
          title: 'Payment not received?',
          body: (
            <>
              <Strong>{pending.rsvp.playerName}</Strong>’s <Strong>{money(pending.rsvp.feeShare)}</Strong> bill goes back
              to unpaid.
            </>
          ),
          action: 'Mark as unpaid',
          variant: 'danger',
        };
      case 'removeFromClub':
        return {
          title: `Remove ${name}?`,
          body: (
            <>
              They leave <Strong>{pending.club.name}</Strong> and come off its upcoming sessions.
            </>
          ),
          action: 'Remove member',
          variant: 'danger',
        };
      default:
        return {
          title: 'Clear their credit?',
          body: (
            <>
              <Strong>{name}</Strong> has <Strong>{money(creditBalance)}</Strong> in <Strong>{ledgerClub?.name}</Strong>.
              It goes to {money(0)}.
            </>
          ),
          action: `Set to ${money(0)}`,
          variant: 'warning',
        };
    }
  };
  const { title, body, action, variant } = copy();

  return (
    <ConfirmModal
      open={Boolean(pending)}
      title={title}
      description={<p>{body}</p>}
      confirmLabel={action}
      variant={variant}
      onCancel={onCancel}
      onConfirm={() => {
        if (pending) return onConfirm(pending);
      }}
    />
  );
};
