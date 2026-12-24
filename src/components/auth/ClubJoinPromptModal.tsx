import React, { useEffect, useId, useRef, useState } from 'react';
import type { Club, Player } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { ClubTerms } from './ClubTerms';

/** Long enough for the dialog to slide away before the caller unmounts it. */
const EXIT_MS = 200;

interface ClubJoinPromptModalProps {
  /** null for a private club the player may not read: the card then shows no club details. */
  club: Club | null;
  clubId: string;
  player: Player;
  hasPendingRequest?: boolean;
  onAcceptJoinClub: (clubId: string) => Promise<void>;
  onCancelRequest?: (clubId: string) => void;
  onDismiss: () => void;
}

export const ClubJoinPromptModal: React.FC<ClubJoinPromptModalProps> = ({
  club,
  clubId,
  hasPendingRequest = false,
  onAcceptJoinClub,
  onCancelRequest,
  onDismiss,
}) => {
  const titleId = useId();
  const [open, setOpen] = useState(true);
  const [joining, setJoining] = useState(false);
  const exitTimerRef = useRef<number | null>(null);
  // No readable club document means a private club behind an invite link.
  const isPrivate = !club || club.visibility === 'private';
  const owner = club?.clubOwnerName || 'the club owner';

  useEffect(
    () => () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    },
    []
  );

  const dismiss = () => {
    setOpen(false);
    if (exitTimerRef.current === null) exitTimerRef.current = window.setTimeout(onDismiss, EXIT_MS);
  };

  const handleJoin = async () => {
    setJoining(true);
    try {
      await onAcceptJoinClub(clubId);
    } finally {
      setJoining(false);
    }
  };

  return (
    <Dialog open={open} onClose={dismiss} labelledBy={titleId}>
      <DialogHeader
        titleId={titleId}
        title={club ? `Join ${club.name}?` : "You've been invited to a private club"}
        onClose={dismiss}
        closeLabel="Close invitation"
      />
      <DialogBody>
        {club?.description && (
          <p className="text-sm text-slate-600 dark:text-slate-400 text-pretty">{club.description}</p>
        )}
        {isPrivate && (
          <div className="space-y-1.5">
            <Badge tone={hasPendingRequest ? 'info' : 'neutral'}>
              {hasPendingRequest ? 'Request sent' : 'Private club'}
            </Badge>
            <p className="text-sm text-slate-600 dark:text-slate-400 text-pretty">
              {hasPendingRequest
                ? `Waiting for ${owner} to approve you. You can join sessions as soon as they do.`
                : `Ask to join and ${owner} will approve you. After that you can join sessions.`}
            </p>
          </div>
        )}
        {club && (
          <section>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              If you cancel a session
            </h3>
            <ClubTerms terms={club} className="mt-0.5" />
          </section>
        )}
      </DialogBody>
      <DialogFooter>
        <Button onClick={dismiss}>Not now</Button>
        {isPrivate && hasPendingRequest ? (
          <Button variant="destructive" onClick={() => onCancelRequest?.(clubId)}>
            Cancel request
          </Button>
        ) : (
          <Button variant="primary" loading={joining} onClick={handleJoin}>
            {isPrivate ? 'Ask to join' : 'Join club'}
          </Button>
        )}
      </DialogFooter>
    </Dialog>
  );
};
