import React from 'react';
import type { Club, Session, SessionRsvp } from '../../types';
import {
  formatClubCurrency,
  getRsvpGuestCount,
  getSessionGoingHeadcount,
} from '../../utils/badmintonLogic';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { AuthLayout } from './AuthLayout';
import { ClubTerms } from './ClubTerms';
import { SessionPanel } from './SessionPanel';

interface SharedSessionPreviewScreenProps {
  session: Session;
  club: Club | null;
  sessionRsvps: SessionRsvp[];
  /**
   * True only when `sessionRsvps` is the real roster. A signed-out visitor cannot read RSVPs (the
   * Firestore rules need a verified club member), so by default the headcount and names are not
   * shown rather than claiming nobody has joined.
   */
  rosterKnown?: boolean;
  /** `club` is the snapshot an invite link carried, not the live club document. */
  termsFromLink?: boolean;
  onJoinSession: () => void;
  onSignIn: () => void;
}

const Fact: React.FC<{ label: string; value: React.ReactNode; children?: React.ReactNode }> = ({
  label,
  value,
  children,
}) => (
  <div className="py-3.5 flex items-baseline justify-between gap-4">
    <dt className="text-sm text-slate-600 dark:text-slate-400 shrink-0">{label}</dt>
    <dd className="text-right min-w-0">
      <span className="block text-sm font-semibold text-slate-900 dark:text-white break-words">{value}</span>
      {children && (
        <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 text-pretty">{children}</span>
      )}
    </dd>
  </div>
);

export const SharedSessionPreviewScreen: React.FC<SharedSessionPreviewScreenProps> = ({
  session,
  club,
  sessionRsvps,
  rosterKnown = false,
  termsFromLink = false,
  onJoinSession,
  onSignIn,
}) => {
  const goingRsvps = sessionRsvps.filter((r) => r.status === 'going');
  const goingHeadcount = getSessionGoingHeadcount(sessionRsvps);
  const spotsOpen = Math.max(0, session.maxPlayers - goingHeadcount);
  const isProposed = session.bookingStatus === 'pending';
  const isCompleted = session.bookingStatus === 'completed';
  const courtFee = formatClubCurrency(session.courtFee, club);
  const canSplit = session.courtFee > 0 && session.maxPlayers > 1;
  const primaryLabel = isCompleted ? 'Create account' : 'Join session';

  return (
    <AuthLayout
      hasStickyBar
      panel={<SessionPanel session={session} club={club} headingAs="h1" />}
    >
      <div className="space-y-7">
        <section aria-labelledby="invite-details">
          <h2 id="invite-details" className="text-base font-bold text-slate-900 dark:text-white font-display">
            {isCompleted ? 'This session has finished' : "You're invited to play"}
          </h2>
          <dl className="mt-1.5 divide-y divide-slate-200/80 dark:divide-white/7">
            <Fact label="Host" value={session.organizerName}>
              {club?.description}
            </Fact>
            <Fact
              label="Cost"
              value={
                canSplit
                  ? `About ${formatClubCurrency(session.courtFee / session.maxPlayers, club)} each`
                  : `${courtFee} court fee`
              }
            >
              {canSplit
                ? `${courtFee} court fee split between ${session.maxPlayers} players. Shuttles are added after you play.`
                : 'Shuttles are split after you play.'}
            </Fact>
            <Fact
              label="Players"
              value={
                rosterKnown ? `${goingHeadcount} of ${session.maxPlayers} going` : `Up to ${session.maxPlayers}`
              }
            >
              {rosterKnown
                ? spotsOpen > 0
                  ? `${spotsOpen} ${spotsOpen === 1 ? 'spot' : 'spots'} left`
                  : isProposed
                  ? 'You can still say you want to play'
                  : 'Full right now'
                : 'Members can see who is going'}
            </Fact>
            {club?.visibility === 'private' && (
              <Fact label="Club" value="Private">
                The owner approves new members
              </Fact>
            )}
          </dl>
        </section>

        {rosterKnown && goingRsvps.length > 0 && (
          <section aria-labelledby="invite-players">
            <h2 id="invite-players" className="text-base font-bold text-slate-900 dark:text-white font-display">
              Who&apos;s going
            </h2>
            <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6">
              {goingRsvps.map((r) => {
                const guests = getRsvpGuestCount(r);
                return (
                  <li key={r.id} className="py-1.5 flex items-center gap-2.5 text-sm">
                    <Avatar name={r.playerName} seed={r.playerId} size="sm" />
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{r.playerName}</span>
                    {guests > 0 && (
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        +{guests} {guests === 1 ? 'guest' : 'guests'}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section aria-labelledby="invite-terms">
          <h2 id="invite-terms" className="text-base font-bold text-slate-900 dark:text-white font-display">
            If you need to cancel
          </h2>
          {club ? (
            <>
              <ClubTerms terms={club} className="mt-1" />
              {termsFromLink && (
                <p className="mt-2 text-2xs text-slate-500 dark:text-slate-400 text-pretty">
                  These were the club&apos;s terms when the invite was shared. Its current terms apply once you
                  join.
                </p>
              )}
            </>
          ) : (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 text-pretty">
              This invite doesn&apos;t include the club&apos;s cancellation terms. You&apos;ll see them after you
              sign in, before you commit.
            </p>
          )}
        </section>

        {/* Phones keep the one action in reach of a thumb; from 1024px it ends the column. */}
        <div className="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:px-5 max-lg:sm:px-8 max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:bg-[color-mix(in_oklab,var(--app-ground)_92%,transparent)] max-lg:backdrop-blur-xl max-lg:border-t max-lg:border-slate-900/7 dark:max-lg:border-white/7">
          <div className="max-w-md mx-auto">
            <Button variant="primary" size="lg" fullWidth onClick={onJoinSession}>
              {primaryLabel}
            </Button>
            <p className="text-xs text-slate-600 dark:text-slate-400 text-center mt-2 lg:mt-3">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onSignIn}
                className="relative font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer before:absolute before:-inset-3"
              >
                Sign in
              </button>
            </p>
          </div>
        </div>
      </div>
    </AuthLayout>
  );
};
