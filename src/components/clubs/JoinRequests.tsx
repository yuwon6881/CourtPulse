import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { ClubJoinRequest } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/PageHeader';
import { collapse } from '../ui/motion';

interface JoinRequestsProps {
  requests: ClubJoinRequest[];
  /** Shown per row when requests for several clubs are listed together. */
  clubNameFor?: (clubId: string) => string | undefined;
  onApprove: (requestId: string) => Promise<void>;
  onReject: (requestId: string) => void;
  className?: string;
}

function requestedOn(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'recently';
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-US', options);
  return `${part({ weekday: 'short' })} ${date.getDate()} ${part({ month: 'short' })}`;
}

/** Players waiting to be let into a private club. First on the page whenever there are any. */
export const JoinRequests: React.FC<JoinRequestsProps> = ({
  requests,
  clubNameFor,
  onApprove,
  onReject,
  className = '',
}) => {
  const [approvingId, setApprovingId] = useState<string | null>(null);
  if (requests.length === 0) return null;

  const approve = async (requestId: string) => {
    setApprovingId(requestId);
    try {
      await onApprove(requestId);
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <section aria-label="Join requests" className={`surface p-4 sm:p-5 ${className}`}>
      <SectionHeader title="Waiting to join" count={requests.length} />
      <ul className="mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
        <AnimatePresence initial={false}>
          {requests.map((request) => {
            const clubName = clubNameFor?.(request.clubId);
            return (
              <motion.li
                key={request.id}
                variants={collapse}
                initial="closed"
                animate="open"
                exit="closed"
                className="overflow-hidden last:-mb-1"
              >
                <div className="py-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
                  <Avatar name={request.playerName} seed={request.playerId} />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {request.playerName}{' '}
                      <span className="text-2xs font-normal text-slate-500 dark:text-slate-400">{request.playerTag}</span>
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {clubName ? `${clubName}, asked ` : 'Asked '}
                      {requestedOn(request.requestedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:h-11">
                    <Button size="sm" disabled={approvingId === request.id} onClick={() => onReject(request.id)}>
                      Decline
                    </Button>
                    <Button
                      size="sm"
                      variant="tonal"
                      loading={approvingId === request.id}
                      onClick={() => void approve(request.id)}
                    >
                      Accept
                    </Button>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </section>
  );
};
