import React, { useMemo, useState } from 'react';
import { Building2, UserPlus } from 'lucide-react';
import type {
  Club,
  PermissionTier,
  Player,
  PlayerBenefitWallet,
  Session,
  SessionRsvp,
} from '../types';
import { getPlayerJoinedClubIds } from '../utils/badmintonLogic';
import type { ActionResult } from '../utils/walletLedger';
import { plural } from './clubs/clubFormat';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { SegmentedControl } from './ui/FormControls';
import { PageHeader } from './ui/PageHeader';
import { TabPanel } from './ui/TabPanel';
import { AddPlayerModal } from './users/AddPlayerModal';
import { DirectoryView } from './users/DirectoryView';
import { LedgerView } from './users/LedgerView';
import { MemberDialog } from './users/MemberDialog';
import {
  DEFAULT_DIRECTORY_FILTERS,
  DEFAULT_LEDGER_FILTERS,
  type DirectoryFilters,
  type DirectoryPerson,
  type LedgerFilters,
} from './users/types';
import { useClubLedger } from './users/useClubLedger';
import type { ChangeWallet } from './wallet/WalletChangeDialog';

interface SiteAdminUserManagementProps {
  players: Player[];
  clubs: Club[];
  activeClub?: Club;
  sessions: Session[];
  rsvps: SessionRsvp[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
  activePlayer: Player;
  permissionTier?: PermissionTier;
  onAdminCreateUser: (data: {
    name: string;
    ratingScore: number;
    clubIds: string[];
  }) => Promise<void>;
  onAdminUpdateUser: (
    playerId: string,
    updates: {
      name: string;
      clubIds: string[];
    }
  ) => Promise<void>;
  onAdminDeleteUser: (playerId: string) => Promise<void>;
  onRemoveMemberFromClub?: (
    playerId: string,
    clubId: string
  ) => Promise<void>;
  onAssignClubOwner: (clubId: string, ownerPlayerId: string) => Promise<void>;
  onAcceptOrClearAllForPlayer: (
    playerId: string,
    method: string,
    clubId?: string
  ) => Promise<boolean>;
  onRejectAllForPlayer?: (playerId: string, clubId?: string) => Promise<boolean>;
  onAcceptOrClearSingleRsvp?: (rsvpId: string, method: string) => Promise<boolean>;
  onAcceptRsvps?: (rsvpIds: string[], method: string) => Promise<boolean>;
  onRejectPaymentForRsvp?: (rsvpId: string) => Promise<boolean>;
  onRecordPartialPaymentForRsvp?: (
    rsvpId: string,
    amountPaid: number,
    method?: string
  ) => Promise<ActionResult>;
  onUpdateRsvpOweAmount?: (
    rsvpId: string,
    updates: {
      remainingOwed: number;
      cashPaidAmount?: number;
      paidMethod?: string;
    }
  ) => Promise<ActionResult>;
  onOpenPlayerProfile?: (playerId: string) => void;
  onOpenSessionLedger?: (sessionId: string) => void;
  onChangeWallet?: ChangeWallet;
  onTakeBackWalletUse?: (rsvpId: string) => Promise<boolean>;
}

type Workspace = 'platform' | 'owned_club';

/** Users: who has an account (site admin), and who owes the club money (its owner). */
export const SiteAdminUserManagement: React.FC<SiteAdminUserManagementProps> = ({
  players,
  clubs,
  activeClub,
  sessions,
  rsvps,
  walletsMap,
  activePlayer,
  permissionTier = 'admin',
  onAdminCreateUser,
  onAdminUpdateUser,
  onAdminDeleteUser,
  onRemoveMemberFromClub,
  onAssignClubOwner,
  onAcceptOrClearAllForPlayer,
  onRejectAllForPlayer,
  onAcceptOrClearSingleRsvp,
  onAcceptRsvps,
  onRejectPaymentForRsvp,
  onRecordPartialPaymentForRsvp,
  onUpdateRsvpOweAmount,
  onOpenPlayerProfile,
  onOpenSessionLedger,
  onChangeWallet,
  onTakeBackWalletUse,
}) => {
  const isSiteAdmin = permissionTier === 'admin';

  const { peopleById, membersByClubId, ownedClubByOwnerId, sessionCountByClubId } = useMemo(() => {
    const clubById = new Map(clubs.map((c) => [c.id, c]));
    const owned = new Map<string, Club>();
    const members = new Map<string, Player[]>(clubs.map((c) => [c.id, []]));
    const sessionCounts = new Map<string, number>();
    const people = new Map<string, DirectoryPerson>();
    for (const club of clubs) {
      if (club.clubOwnerPlayerId) owned.set(club.clubOwnerPlayerId, club);
    }
    for (const player of players) {
      const joinedIds = getPlayerJoinedClubIds(player);
      const joinedClubs: Club[] = [];
      for (const clubId of joinedIds) {
        members.get(clubId)?.push(player);
        const club = clubById.get(clubId);
        if (club) joinedClubs.push(club);
      }
      people.set(player.id, { player, joinedIds, joinedClubs, ownedClub: owned.get(player.id) ?? null });
    }
    for (const session of sessions) {
      sessionCounts.set(session.clubId, (sessionCounts.get(session.clubId) ?? 0) + 1);
    }
    return {
      peopleById: people,
      membersByClubId: members,
      ownedClubByOwnerId: owned,
      sessionCountByClubId: sessionCounts,
    };
  }, [clubs, players, sessions]);
  const people = useMemo(() => [...peopleById.values()], [peopleById]);

  const myOwnedClub = ownedClubByOwnerId.get(activePlayer.id) ?? null;
  // The only club whose balances and credit may be shown: one the signed-in person owns.
  const ledgerClub: Club | null =
    myOwnedClub ??
    (!isSiteAdmin && activeClub && activeClub.clubOwnerPlayerId === activePlayer.id ? activeClub : null);
  const ledgerMembers = useMemo(
    () => (ledgerClub ? membersByClubId.get(ledgerClub.id) ?? [] : []),
    [ledgerClub, membersByClubId]
  );
  const clubLedger = useClubLedger({ club: ledgerClub, members: ledgerMembers, sessions, rsvps, walletsMap });

  // A site admin starts on the directory and can switch to the ledger of a club they own.
  // A club owner only ever sees their club's ledger.
  const [adminWorkspace, setAdminWorkspace] = useState<Workspace>('platform');
  const workspace: Workspace = !isSiteAdmin
    ? 'owned_club'
    : adminWorkspace === 'owned_club' && myOwnedClub
      ? 'owned_club'
      : 'platform';

  const [directoryFilters, setDirectoryFilters] = useState<DirectoryFilters>(DEFAULT_DIRECTORY_FILTERS);
  const [ledgerFilters, setLedgerFilters] = useState<LedgerFilters>(DEFAULT_LEDGER_FILTERS);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [openMember, setOpenMember] = useState<{ playerId: string; inLedger: boolean } | null>(null);
  const [savedPlayerId, setSavedPlayerId] = useState<string | null>(null);

  const openPerson = openMember ? peopleById.get(openMember.playerId) ?? null : null;
  const openSummary = openMember?.inLedger ? clubLedger.summaryByPlayerId.get(openMember.playerId) : undefined;

  const newPlayerClub =
    ledgerClub ??
    (activeClub && activeClub.id !== 'club_empty_placeholder' ? activeClub : undefined) ??
    clubs[0];

  const savePerson = async ({ player, joinedIds, ownedClub }: DirectoryPerson, name: string, ownedClubId: string) => {
    const givesClub = ownedClubId !== 'NONE';
    await onAdminUpdateUser(player.id, {
      name,
      clubIds: givesClub && !joinedIds.includes(ownedClubId) ? [...joinedIds, ownedClubId] : joinedIds,
    });
    if (givesClub && ownedClub?.id !== ownedClubId) await onAssignClubOwner(ownedClubId, player.id);
    setOpenMember(null);
    setSavedPlayerId(player.id);
    window.setTimeout(() => setSavedPlayerId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={workspace === 'platform' ? 'Users' : 'Club ledger'}
        subtitle={
          workspace === 'platform'
            ? `${plural(players.length, 'person', 'people')}, ${plural(clubs.length, 'club')}`
            : ledgerClub?.name
        }
        actions={
          <Button variant="primary" icon={<UserPlus />} onClick={() => setShowAddPlayer(true)}>
            Add player
          </Button>
        }
      >
        {isSiteAdmin && myOwnedClub && (
          <SegmentedControl<Workspace>
            className="max-sm:flex max-sm:w-full"
            options={[
              { value: 'platform', label: 'Directory', count: players.length },
              { value: 'owned_club', label: 'Club ledger', count: ledgerMembers.length },
            ]}
            value={workspace}
            onChange={setAdminWorkspace}
          />
        )}
      </PageHeader>

      <TabPanel id={workspace}>
        {workspace === 'platform' ? (
          <DirectoryView
            people={people}
            clubs={clubs}
            activePlayerId={activePlayer.id}
            filters={directoryFilters}
            onFilters={setDirectoryFilters}
            savedPlayerId={savedPlayerId}
            sessionCountFor={(clubId) => sessionCountByClubId.get(clubId) ?? 0}
            onOpenPerson={(player) => setOpenMember({ playerId: player.id, inLedger: false })}
            ownClubId={myOwnedClub?.id}
            onOpenLedger={() => setAdminWorkspace('owned_club')}
          />
        ) : ledgerClub ? (
          <LedgerView
            club={ledgerClub}
            clubLedger={clubLedger}
            activePlayerId={activePlayer.id}
            filters={ledgerFilters}
            onFilters={setLedgerFilters}
            savedPlayerId={savedPlayerId}
            onOpenMember={(player) => setOpenMember({ playerId: player.id, inLedger: true })}
          />
        ) : (
          <EmptyState icon={<Building2 />} title="You don’t run a club">
            Members and their payments show here once a site admin makes you a club’s owner.
          </EmptyState>
        )}
      </TabPanel>

      <AddPlayerModal
        open={showAddPlayer}
        onClose={() => setShowAddPlayer(false)}
        club={newPlayerClub}
        onAdd={({ name, ratingScore }) =>
          onAdminCreateUser({ name, ratingScore, clubIds: newPlayerClub ? [newPlayerClub.id] : [] })
        }
      />

      <MemberDialog
        person={openPerson}
        ledger={ledgerClub && openSummary ? { club: ledgerClub, summary: openSummary } : undefined}
        clubs={clubs}
        activePlayerId={activePlayer.id}
        isSiteAdmin={isSiteAdmin}
        playerCount={players.length}
        onClose={() => setOpenMember(null)}
        onSave={savePerson}
        onDelete={onAdminDeleteUser}
        onRemoveFromClub={onRemoveMemberFromClub}
        onConfirmAll={onAcceptOrClearAllForPlayer}
        onRejectAll={onRejectAllForPlayer}
        onConfirmBill={onAcceptOrClearSingleRsvp}
        onConfirmBills={onAcceptRsvps}
        onRejectBill={onRejectPaymentForRsvp}
        onPartPayment={onRecordPartialPaymentForRsvp}
        onChangeAmount={onUpdateRsvpOweAmount}
        onOpenProfile={onOpenPlayerProfile}
        onOpenSession={onOpenSessionLedger}
        onChangeWallet={onChangeWallet}
        onTakeBackWalletUse={onTakeBackWalletUse}
      />
    </div>
  );
};
