import React from 'react';
import type { Club, Player } from '../../types';
import { ConfirmModal } from '../ui/FormControls';

/** The step waiting for a yes, with whatever it applies to. */
export type PendingClubStep =
  | { kind: 'handOver'; club: Club; player: Player }
  | { kind: 'delete'; club: Club }
  | { kind: 'leave'; club: Club }
  | { kind: 'removeMember'; club: Club; player: Player };

interface ClubConfirmProps {
  pending: PendingClubStep | null;
  onCancel: () => void;
  onConfirm: (step: PendingClubStep) => void | Promise<void>;
}

const Strong: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong className="font-semibold">{children}</strong>
);

function copyFor(step: PendingClubStep): {
  title: string;
  body: React.ReactNode;
  action: string;
  variant: 'danger' | 'warning';
} {
  const club = <Strong>{step.club.name}</Strong>;
  switch (step.kind) {
    case 'handOver':
      return {
        title: 'Hand over this club?',
        body: (
          <>
            <Strong>{step.player.name}</Strong> becomes the owner of {club} and takes over its sessions, settings and
            money.
          </>
        ),
        action: 'Hand over',
        variant: 'warning',
      };
    case 'delete':
      return {
        title: 'Delete this club?',
        body: <>{club} goes for good, with all its sessions, sign-ups and settings. This can’t be undone.</>,
        action: 'Delete club',
        variant: 'danger',
      };
    case 'leave':
      return {
        title: `Leave ${step.club.name}?`,
        body: (
          <>
            You’re taken off its upcoming sessions.{' '}
            {step.club.visibility === 'private'
              ? 'To come back, you’ll need to ask to join again.'
              : 'You can join again whenever you like.'}
          </>
        ),
        action: 'Leave club',
        variant: 'danger',
      };
    case 'removeMember':
      return {
        title: `Remove ${step.player.name}?`,
        body: <>They leave {club} and come off its upcoming sessions.</>,
        action: 'Remove member',
        variant: 'danger',
      };
  }
}

/** Every "are you sure?" the Clubs view can ask. */
export const ClubConfirm: React.FC<ClubConfirmProps> = ({ pending, onCancel, onConfirm }) => {
  const copy = pending ? copyFor(pending) : null;
  return (
    <ConfirmModal
      open={Boolean(pending)}
      title={copy?.title ?? ''}
      description={<p>{copy?.body}</p>}
      confirmLabel={copy?.action}
      variant={copy?.variant}
      onCancel={onCancel}
      onConfirm={() => {
        if (pending) return onConfirm(pending);
      }}
    />
  );
};
