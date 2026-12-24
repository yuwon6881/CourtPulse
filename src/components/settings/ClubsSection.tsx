import React, { useState } from 'react';
import { Users } from 'lucide-react';
import type { Club, OutstandingDebtItem, Player, PlayerBenefitWallet } from '../../types';
import { formatClubCurrency, getPlayerClubWallet } from '../../utils/badmintonLogic';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ConfirmModal, FormAlertBanner } from '../ui/FormControls';
import { SettingsSection } from './SettingsSection';

interface ClubsSectionProps {
  player: Player;
  clubs: Club[];
  /** The club chosen in the top bar, marked when there is more than one to tell apart. */
  activeClubId: string | null;
  debts: OutstandingDebtItem[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
  onLeaveClub?: (clubId: string) => Promise<void>;
  onOpenClubsView?: () => void;
}

function describeWallet(wallet: PlayerBenefitWallet, club: Club): string {
  if (wallet.waiveAllFees) return 'Your fees are waived here';
  const parts: string[] = [];
  if ((wallet.creditBalance || 0) > 0) parts.push(`${formatClubCurrency(wallet.creditBalance || 0, club)} credit`);
  const passes = wallet.freeSessionPasses || 0;
  if (passes > 0) parts.push(`${passes} free ${passes === 1 ? 'session' : 'sessions'}`);
  return parts.length > 0 ? parts.join(' and ') : 'No credit or free sessions';
}

export const ClubsSection: React.FC<ClubsSectionProps> = ({
  player,
  clubs,
  activeClubId,
  debts,
  walletsMap,
  onLeaveClub,
  onOpenClubsView,
}) => {
  const [pendingLeaveClub, setPendingLeaveClub] = useState<Club | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  return (
    <SettingsSection title="Clubs" description="Your membership, credit and free sessions in each club.">
      {leaveError && (
        <div className="p-4 sm:p-5">
          <FormAlertBanner variant="error" message={leaveError} onDismiss={() => setLeaveError(null)} />
        </div>
      )}

      {clubs.length === 0 ? (
        <EmptyState
          size="inline"
          icon={<Users />}
          title="No clubs yet"
          action={
            onOpenClubsView && (
              <Button variant="primary" onClick={onOpenClubsView}>
                Browse clubs
              </Button>
            )
          }
        >
          Join a club and your membership, credit and free sessions show up here.
        </EmptyState>
      ) : (
        clubs.map((club) => {
          const isOwner = club.clubOwnerPlayerId === player.id;
          const wallet = getPlayerClubWallet(player, club.id, walletsMap);
          const unpaid = debts
            .filter(
              (d) =>
                d.rsvp.clubId === club.id &&
                (d.rsvp.paidStatus === 'unpaid' || d.rsvp.paidStatus === 'pending_approval')
            )
            .reduce((acc, d) => acc + d.rsvp.feeShare, 0);
          const canLeave = !isOwner && Boolean(onLeaveClub);
          return (
            <div key={club.id} className="p-4 sm:p-5 flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white break-words min-w-0">{club.name}</h3>
                  <Badge tone={isOwner ? 'brand' : 'neutral'}>{isOwner ? 'Owner' : 'Member'}</Badge>
                  {clubs.length > 1 && club.id === activeClubId && <Badge>Viewing now</Badge>}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">{describeWallet(wallet, club)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cancel free up to {club.freeCancelHours} {club.freeCancelHours === 1 ? 'hour' : 'hours'} before, then{' '}
                  {club.lateCancelFeePercent}% of your share
                </p>
                {canLeave && unpaid > 0 && (
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Settle {formatClubCurrency(unpaid, club)} before you can leave
                  </p>
                )}
              </div>
              {canLeave && (
                <Button
                  size="sm"
                  disabled={unpaid > 0}
                  aria-label={`Leave ${club.name}`}
                  onClick={() => {
                    setLeaveError(null);
                    setPendingLeaveClub(club);
                  }}
                >
                  Leave
                </Button>
              )}
            </div>
          );
        })
      )}

      {onLeaveClub && (
        <ConfirmModal
          open={Boolean(pendingLeaveClub)}
          title={pendingLeaveClub ? `Leave ${pendingLeaveClub.name}?` : 'Leave club?'}
          description={
            <p>
              You&apos;ll be taken off any upcoming sessions there. You can join again later; a private club has to
              approve you first.
            </p>
          }
          confirmLabel="Leave club"
          cancelLabel="Stay"
          variant="danger"
          onCancel={() => setPendingLeaveClub(null)}
          onConfirm={async () => {
            if (!pendingLeaveClub) return;
            setLeaveError(null);
            try {
              await onLeaveClub(pendingLeaveClub.id);
            } catch (err) {
              setLeaveError(err instanceof Error ? err.message : 'You could not leave the club. Try again.');
            } finally {
              setPendingLeaveClub(null);
            }
          }}
        />
      )}
    </SettingsSection>
  );
};
