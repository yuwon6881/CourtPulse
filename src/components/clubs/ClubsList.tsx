import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Building2, Lock, Plus, Search } from 'lucide-react';
import type { Club, ClubJoinRequest, Player, Session } from '../../types';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { StyledInput } from '../ui/FormControls';
import { listContainer } from '../ui/motion';
import { PageHeader, SectionHeader } from '../ui/PageHeader';
import type { ClubRole } from './ClubBadges';
import { ClubCard } from './ClubCard';
import type { ClubPageTab } from './ClubPage';
import { JoinRequests } from './JoinRequests';

/** From this many clubs on, the lists are worth searching. */
const SEARCHABLE_CLUB_COUNT = 7;

interface ClubsListProps {
  clubs: Club[];
  joinedClubs: Club[];
  unjoinedClubs: Club[];
  sessions: Session[];
  isSiteAdmin: boolean;
  search: string;
  onSearch: (search: string) => void;
  membersOf: (clubId: string) => Player[];
  roleIn: (club: Club) => ClubRole;
  /** Clubs whose settings this person can change get a shortcut to them. */
  canManage: (club: Club) => boolean;
  /** The viewer's own requests to join private clubs. */
  myRequests: ClubJoinRequest[];
  /** Requests waiting on the viewer. */
  requestsToAnswer: ClubJoinRequest[];
  onApproveRequest: (requestId: string) => Promise<void>;
  onRejectRequest: (requestId: string) => void;
  onCancelRequest: (clubId: string) => void;
  onJoin: (clubId: string) => void;
  onOpen: (club: Club, tab: ClubPageTab) => void;
  onCreate: () => void;
}

/** The Clubs landing page: requests to answer, my clubs, then the ones I could join. */
export const ClubsList: React.FC<ClubsListProps> = ({
  clubs,
  joinedClubs,
  unjoinedClubs,
  sessions,
  isSiteAdmin,
  search,
  onSearch,
  membersOf,
  roleIn,
  canManage,
  myRequests,
  requestsToAnswer,
  onApproveRequest,
  onRejectRequest,
  onCancelRequest,
  onJoin,
  onOpen,
  onCreate,
}) => {
  // A site admin is handed every club as "joined"; list the ones they are not in only once, below.
  const { myClubs, otherClubs } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = (c: Club) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      (c.clubOwnerName || '').toLowerCase().includes(q);
    const unjoinedIds = new Set(unjoinedClubs.map((c) => c.id));
    return {
      myClubs: joinedClubs.filter((c) => !unjoinedIds.has(c.id) && matches(c)),
      otherClubs: unjoinedClubs.filter(matches),
    };
  }, [joinedClubs, unjoinedClubs, search]);

  // Private clubs I asked to join but cannot read: shown without any detail, so I can still cancel.
  const hiddenRequests = useMemo(
    () => myRequests.filter((r) => !clubs.some((c) => c.id === r.clubId)),
    [myRequests, clubs]
  );
  const hasRequested = (club: Club) =>
    club.visibility === 'private' && myRequests.some((r) => r.clubId === club.id);

  const sideBySide = myClubs.length === 1 && otherClubs.length > 0;
  const grid = sideBySide ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 lg:grid-cols-2 gap-4';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clubs"
        actions={
          isSiteAdmin && (
            <Button variant="primary" icon={<Plus />} onClick={onCreate}>
              Create club
            </Button>
          )
        }
      >
        {clubs.length >= SEARCHABLE_CLUB_COUNT && (
          <StyledInput
            containerClassName="sm:max-w-sm"
            type="text"
            icon={<Search className="size-4" />}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onClear={() => onSearch('')}
            placeholder="Search clubs or owners"
            aria-label="Search clubs or owners"
          />
        )}
      </PageHeader>

      <JoinRequests
        requests={requestsToAnswer}
        clubNameFor={isSiteAdmin ? (clubId) => clubs.find((c) => c.id === clubId)?.name : undefined}
        onApprove={onApproveRequest}
        onReject={onRejectRequest}
      />

      {joinedClubs.length === 0 && (
        <EmptyState
          icon={<Building2 />}
          title={clubs.length === 0 ? 'No clubs yet' : 'You’re not in a club yet'}
        >
          {clubs.length > 0
            ? 'Pick one below. Public clubs let you in straight away; private clubs ask the owner first.'
            : isSiteAdmin
              ? 'Create a club and choose its owner. They take it from there.'
              : 'Clubs appear here as soon as one is open to you.'}
        </EmptyState>
      )}

      {search.trim() && myClubs.length === 0 && otherClubs.length === 0 && (
        <EmptyState size="inline" icon={<Search />} title="No club matches">
          Try a shorter name, or the owner’s name.
        </EmptyState>
      )}

      <div className={sideBySide ? 'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start' : 'space-y-6'}>
        {myClubs.length > 0 && (
          <section aria-label="Your clubs" className="space-y-3">
            <SectionHeader title="Your clubs" />
            <motion.div variants={listContainer} initial="hidden" animate="shown" className={grid}>
              {myClubs.map((club) => (
                <ClubCard
                  key={club.id}
                  club={club}
                  members={membersOf(club.id)}
                  sessions={sessions}
                  role={roleIn(club)}
                  onOpen={() => onOpen(club, 'members')}
                  action={
                    canManage(club) ? (
                      <Button variant="tonal" onClick={() => onOpen(club, 'settings')}>
                        Manage
                      </Button>
                    ) : undefined
                  }
                />
              ))}
            </motion.div>
          </section>
        )}

        {otherClubs.length > 0 && (
          <section aria-label="Clubs you can join" className="space-y-3">
            <SectionHeader title={isSiteAdmin ? 'Other clubs' : 'Clubs you can join'} />
            <motion.div variants={listContainer} initial="hidden" animate="shown" className={grid}>
              {otherClubs.map((club) => (
                <ClubCard
                  key={club.id}
                  club={club}
                  members={membersOf(club.id)}
                  sessions={sessions}
                  role={roleIn(club)}
                  requested={hasRequested(club)}
                  onOpen={isSiteAdmin ? () => onOpen(club, 'members') : undefined}
                  action={
                    hasRequested(club) ? (
                      <Button variant="ghost" onClick={() => onCancelRequest(club.id)}>
                        Cancel request
                      </Button>
                    ) : (
                      <Button variant="tonal" onClick={() => onJoin(club.id)}>
                        {club.visibility === 'private' ? 'Ask to join' : 'Join club'}
                      </Button>
                    )
                  }
                />
              ))}
            </motion.div>
          </section>
        )}
      </div>

      {hiddenRequests.length > 0 && (
        <section aria-label="Your requests" className="space-y-3">
          <SectionHeader title="You asked to join" />
          <ul className="surface divide-y divide-slate-200/70 dark:divide-white/6">
            {hiddenRequests.map((request) => (
              <li key={request.id} className="min-h-16 px-4 sm:px-5 py-3 flex items-center gap-3">
                <span className="size-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                  <Lock className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Private club</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Waiting for the owner</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onCancelRequest(request.clubId)}>
                  Cancel request
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
