import React, { useState } from 'react';
import type { Player } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/PageHeader';

export interface AccountLinkClaim {
  uid: string;
  playerId: string;
  email: string;
  displayName: string;
}

interface AccountLinkRequestsProps {
  claims: AccountLinkClaim[];
  players: Player[];
  onLink: (uid: string) => Promise<void>;
  onDecline: (uid: string) => Promise<void>;
}

/** Sign-ins asking to take over an existing player profile. The site admin confirms who they are. */
export const AccountLinkRequests: React.FC<AccountLinkRequestsProps> = ({ claims, players, onLink, onDecline }) => {
  const [busy, setBusy] = useState<{ uid: string; action: 'link' | 'decline' } | null>(null);
  if (claims.length === 0) return null;

  const run = async (uid: string, action: 'link' | 'decline') => {
    setBusy({ uid, action });
    try {
      await (action === 'link' ? onLink(uid) : onDecline(uid));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label="Account link requests" className="surface p-4 sm:p-5 mb-6">
      <SectionHeader
        title="Accounts to link"
        count={claims.length}
        description="Check that the person owns this profile before you link it to their sign-in."
      />
      <ul className="mt-1 -mb-1 divide-y divide-slate-200/70 dark:divide-white/6">
        {claims.map((claim) => {
          const target = players.find((p) => p.id === claim.playerId);
          const name = claim.displayName || claim.email;
          return (
            <li key={claim.uid} className="py-3 flex flex-wrap items-center gap-x-3 gap-y-2.5">
              <Avatar name={name} seed={claim.uid} />
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-sm font-semibold text-slate-900 dark:text-white break-words">{name}</p>
                {claim.displayName && (
                  <p className="text-2xs text-slate-600 dark:text-slate-400 break-all">{claim.email}</p>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                  {!target ? (
                    'The profile they asked for no longer exists.'
                  ) : (
                    <>
                      Wants{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {target.name} ({target.playerTag})
                      </span>
                      {target.authUid && ', which is already linked to another account'}
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:h-11">
                <Button
                  size="sm"
                  disabled={busy?.uid === claim.uid}
                  loading={busy?.uid === claim.uid && busy.action === 'decline'}
                  onClick={() => void run(claim.uid, 'decline')}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant="tonal"
                  disabled={!target || Boolean(target.authUid) || busy?.uid === claim.uid}
                  loading={busy?.uid === claim.uid && busy.action === 'link'}
                  onClick={() => void run(claim.uid, 'link')}
                >
                  Link account
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
