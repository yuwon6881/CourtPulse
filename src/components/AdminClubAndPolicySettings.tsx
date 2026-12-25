import React, { useMemo, useRef, useState } from 'react';
import type {
  Club,
  ClubJoinRequest,
  ClubVisibility,
  OutstandingDebtItem,
  PermissionTier,
  Player,
  PlayerBenefitWallet,
  Session,
  SessionRsvp,
} from '../types';
import {
  buildShareableClubAndSessionUrl,
  getPlayerClubWallet,
  hasPlayerJoinedClub,
} from '../utils/badmintonLogic';
import {
  copyTextReliable,
  createOrReuseShortInviteUrl,
  getCachedShortInviteUrl,
} from '../utils/shortInvite';
import { ChangeOwnerModal } from './clubs/ChangeOwnerModal';
import type { ClubRole } from './clubs/ClubBadges';
import { ClubConfirm, type PendingClubStep } from './clubs/ClubConfirm';
import { ClubMembers } from './clubs/ClubMembers';
import { ClubPage, type ClubPageTab } from './clubs/ClubPage';
import { ClubsList } from './clubs/ClubsList';
import { ClubSettingsPanel } from './clubs/ClubSettingsPanel';
import { CreateClubModal, type NewClubData } from './clubs/CreateClubModal';
import { JoinRequests } from './clubs/JoinRequests';
import { MemberWalletModal } from './clubs/MemberWalletModal';
import { listWalletBills } from '../utils/walletChange';
import type { ClubSettingsUpdates } from './clubs/useClubSettingsForm';
import { ViewTransition } from './shell/ViewTransition';
import { FormAlertBanner } from './ui/FormControls';
import { Toast } from './ui/Toast';
import { useWalletChange, type ChangeWallet } from './wallet/WalletChangeDialog';

interface AdminClubAndPolicySettingsProps {
  clubs: Club[];
  userJoinedClubs: Club[];
  unjoinedClubs: Club[];
  activeClub: Club;
  players: Player[];
  sessions: Session[];
  rsvps: SessionRsvp[];
  activePlayer: Player;
  activePlayerDebts?: OutstandingDebtItem[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
  permissionTier: PermissionTier;
  canManageActiveClub: boolean;
  onSelectClub: (clubId: string) => void;
  onJoinClub: (clubId: string) => Promise<void>;
  onLeaveClub?: (clubId: string) => Promise<void>;
  onRemoveMemberFromClub?: (playerId: string, clubId: string) => Promise<void>;
  onAdminAddMemberToClub: (name: string, targetClubId?: string) => Promise<void>;
  onAssignClubOwner: (clubId: string, ownerPlayerId: string) => Promise<void>;
  onDeleteClub: (clubId: string) => Promise<void>;
  clubJoinRequests: ClubJoinRequest[];
  onCancelJoinRequest: (clubId: string) => void;
  onApproveJoinRequest: (requestId: string) => Promise<void>;
  onRejectJoinRequest: (requestId: string) => void;
  onUpdateClubVisibility: (clubId: string, visibility: ClubVisibility) => void;
  onCreateNewClub: (clubData: NewClubData) => Promise<Club | null>;
  onUpdateClubSettings?: (clubId: string, updates: ClubSettingsUpdates) => Promise<boolean | void>;
  onTriggerClubJoinPromptPreview?: (clubId: string) => void;
  onOpenUsersDirectory?: () => void;
  onChangeWallet?: ChangeWallet;
}

/** Clubs: the ones I am in, the ones I could join, and each club's own page. */
export const AdminClubAndPolicySettings: React.FC<AdminClubAndPolicySettingsProps> = ({
  clubs,
  userJoinedClubs,
  unjoinedClubs,
  players,
  sessions,
  rsvps,
  activePlayer,
  activePlayerDebts = [],
  walletsMap,
  permissionTier,
  onSelectClub,
  onJoinClub,
  onLeaveClub,
  onRemoveMemberFromClub,
  onAssignClubOwner,
  onDeleteClub,
  clubJoinRequests,
  onCancelJoinRequest,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onUpdateClubVisibility,
  onCreateNewClub,
  onUpdateClubSettings,
  onTriggerClubJoinPromptPreview,
  onChangeWallet,
}) => {
  const isSiteAdmin = permissionTier === 'admin';
  const isClubOwnerTier = permissionTier === 'club_owner';

  const [openClubId, setOpenClubId] = useState<string | null>(null);
  const [clubPageTab, setClubPageTab] = useState<ClubPageTab>('members');
  const [clubSearch, setClubSearch] = useState('');
  const [showCreateClub, setShowCreateClub] = useState(false);
  const [walletPlayerId, setWalletPlayerId] = useState<string | null>(null);
  const [changingOwner, setChangingOwner] = useState(false);
  const [pending, setPending] = useState<PendingClubStep | null>(null);
  const [membershipError, setMembershipError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [copiedClubId, setCopiedClubId] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = (message: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      setCopiedClubId(null);
    }, 2500);
  };

  const membersByClubId = useMemo(() => {
    const map = new Map<string, Player[]>();
    for (const club of clubs) {
      map.set(
        club.id,
        players.filter((p) => hasPlayerJoinedClub(p, club.id))
      );
    }
    return map;
  }, [clubs, players]);
  const membersOf = (clubId: string) => membersByClubId.get(clubId) ?? [];

  const isOwnerOf = (club: Club) => club.clubOwnerPlayerId === activePlayer.id;
  const canManageClub = (club: Club) => isSiteAdmin || (isClubOwnerTier && isOwnerOf(club));
  const roleIn = (club: Club): ClubRole =>
    isOwnerOf(club) ? 'owner' : hasPlayerJoinedClub(activePlayer, club.id) ? 'member' : 'none';

  const myRequests = useMemo(
    () => clubJoinRequests.filter((r) => r.playerId === activePlayer.id),
    [clubJoinRequests, activePlayer.id]
  );
  // Requests waiting on this club owner or site admin, for the private clubs they manage.
  const requestsToAnswer = useMemo(
    () =>
      clubJoinRequests
        .filter((r) => {
          const club = clubs.find((c) => c.id === r.clubId);
          return Boolean(
            club && (isSiteAdmin || (isClubOwnerTier && club.clubOwnerPlayerId === activePlayer.id))
          );
        })
        .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)),
    [clubJoinRequests, clubs, isSiteAdmin, isClubOwnerTier, activePlayer.id]
  );

  const openClub = openClubId ? clubs.find((c) => c.id === openClubId) ?? null : null;

  const openClubPage = (club: Club, tab: ClubPageTab) => {
    setMembershipError(null);
    setClubPageTab(tab);
    onSelectClub(club.id);
    setOpenClubId(club.id);
  };

  const copyInvite = async (clubId: string) => {
    const cached = getCachedShortInviteUrl(clubId);
    const ok = await copyTextReliable(cached ? cached : createOrReuseShortInviteUrl({ clubId }));
    if (ok) {
      setCopiedClubId(clubId);
      showToast('Invite link copied');
    }
  };

  const walletPlayer = walletPlayerId ? players.find((p) => p.id === walletPlayerId) : undefined;
  const walletTarget =
    walletPlayer && openClub
      ? { player: walletPlayer, club: openClub, wallet: getPlayerClubWallet(walletPlayer, openClub.id, walletsMap) }
      : null;
  const walletChange = useWalletChange(
    walletTarget && onChangeWallet
      ? {
          ...walletTarget,
          bills: listWalletBills({
            playerId: walletTarget.player.id,
            clubId: walletTarget.club.id,
            sessions,
            rsvps,
          }),
          onChange: onChangeWallet,
          onDone: (message) => {
            setWalletPlayerId(null);
            showToast(message);
          },
        }
      : null
  );

  const runConfirmed = async (step: PendingClubStep) => {
    setPending(null);
    switch (step.kind) {
      case 'handOver':
        setChangingOwner(false);
        await onAssignClubOwner(step.club.id, step.player.id);
        break;
      case 'delete':
        setOpenClubId(null);
        await onDeleteClub(step.club.id);
        break;
      case 'leave':
        try {
          await onLeaveClub?.(step.club.id);
          setOpenClubId(null);
        } catch (err) {
          setMembershipError(err instanceof Error ? err.message : 'Unable to leave club.');
        }
        break;
      case 'removeMember':
        try {
          await onRemoveMemberFromClub?.(step.player.id, step.club.id);
        } catch (err) {
          setMembershipError(err instanceof Error ? err.message : 'Unable to remove member from club.');
        }
        break;
    }
  };

  const renderClub = (club: Club) => {
    const manages = canManageClub(club);
    const ownsIt = permissionTier !== 'user' && isOwnerOf(club);
    const canLeave = Boolean(onLeaveClub) && hasPlayerJoinedClub(activePlayer, club.id) && !isOwnerOf(club);
    const dueAmount = activePlayerDebts
      .filter(
        (d) =>
          d.rsvp.clubId === club.id &&
          (d.rsvp.paidStatus === 'unpaid' || d.rsvp.paidStatus === 'pending_approval')
      )
      .reduce((sum, d) => sum + d.rsvp.feeShare, 0);
    const members = membersOf(club.id);
    return (
      <ClubPage
        club={club}
        role={roleIn(club)}
        memberCount={members.length}
        sessions={sessions}
        tab={clubPageTab}
        onChangeTab={setClubPageTab}
        onBack={() => setOpenClubId(null)}
        inviteCopied={copiedClubId === club.id}
        onCopyInvite={() => void copyInvite(club.id)}
        leave={
          canLeave
            ? {
                dueAmount,
                onLeave: () => {
                  setMembershipError(null);
                  setPending({ kind: 'leave', club });
                },
              }
            : undefined
        }
        members={
          <>
            <FormAlertBanner variant="error" message={membershipError} onDismiss={() => setMembershipError(null)} />
            <JoinRequests
              requests={requestsToAnswer.filter((r) => r.clubId === club.id)}
              onApprove={onApproveJoinRequest}
              onReject={onRejectJoinRequest}
            />
            <ClubMembers
              club={club}
              members={members}
              activePlayerId={activePlayer.id}
              walletsMap={walletsMap}
              onEditWallet={ownsIt && onChangeWallet ? (player) => setWalletPlayerId(player.id) : undefined}
              onRemoveMember={
                manages && onRemoveMemberFromClub
                  ? (player) => {
                      setMembershipError(null);
                      setPending({ kind: 'removeMember', player, club });
                    }
                  : undefined
              }
            />
          </>
        }
        settings={
          manages && onUpdateClubSettings ? (
            <ClubSettingsPanel
              key={club.id}
              club={club}
              canManage={manages}
              inviteUrl={getCachedShortInviteUrl(club.id) || buildShareableClubAndSessionUrl(club.id)}
              inviteCopied={copiedClubId === club.id}
              onCopyInvite={() => void copyInvite(club.id)}
              onPreviewJoinScreen={
                onTriggerClubJoinPromptPreview ? () => onTriggerClubJoinPromptPreview(club.id) : undefined
              }
              onUpdateClubSettings={onUpdateClubSettings}
              onUpdateClubVisibility={onUpdateClubVisibility}
              onSaved={() => showToast('Club settings saved')}
              onEdit={() => setToast(null)}
              onChangeOwner={isSiteAdmin ? () => setChangingOwner(true) : undefined}
              onDeleteClub={isSiteAdmin && clubs.length > 1 ? () => setPending({ kind: 'delete', club }) : undefined}
            />
          ) : undefined
        }
      />
    );
  };

  return (
    <>
      <ViewTransition viewKey={openClub ? openClub.id : 'clubs'} depth={openClub ? 1 : 0}>
        {openClub ? (
          renderClub(openClub)
        ) : (
          <ClubsList
            clubs={clubs}
            joinedClubs={userJoinedClubs}
            unjoinedClubs={unjoinedClubs}
            sessions={sessions}
            isSiteAdmin={isSiteAdmin}
            search={clubSearch}
            onSearch={setClubSearch}
            membersOf={membersOf}
            roleIn={roleIn}
            canManage={(club) => canManageClub(club) && Boolean(onUpdateClubSettings)}
            myRequests={myRequests}
            requestsToAnswer={requestsToAnswer}
            onApproveRequest={onApproveJoinRequest}
            onRejectRequest={onRejectJoinRequest}
            onCancelRequest={onCancelJoinRequest}
            onJoin={(clubId) => void onJoinClub(clubId)}
            onOpen={openClubPage}
            onCreate={() => setShowCreateClub(true)}
          />
        )}
      </ViewTransition>

      <CreateClubModal
        open={showCreateClub}
        onClose={() => setShowCreateClub(false)}
        clubs={clubs}
        players={players}
        activePlayer={activePlayer}
        isSiteAdmin={isSiteAdmin}
        onCreate={onCreateNewClub}
        onCreated={(club) => {
          setShowCreateClub(false);
          onSelectClub(club.id);
          showToast(`${club.name} created`);
        }}
      />

      <MemberWalletModal
        target={walletTarget}
        onClose={() => setWalletPlayerId(null)}
        onRequest={walletChange.request}
      />
      {walletChange.dialog}

      <ChangeOwnerModal
        club={changingOwner ? openClub : null}
        clubs={clubs}
        players={players}
        onClose={() => setChangingOwner(false)}
        onPick={(player) => {
          if (openClub) setPending({ kind: 'handOver', club: openClub, player });
        }}
      />

      <ClubConfirm pending={pending} onCancel={() => setPending(null)} onConfirm={runConfirmed} />

      <Toast message={toast} tone="success" onDismiss={() => setToast(null)} />
    </>
  );
};
