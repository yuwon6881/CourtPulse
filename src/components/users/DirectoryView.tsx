import React, { useDeferredValue, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronRight, UserSearch } from 'lucide-react';
import type { Club, Player } from '../../types';
import { ClubMark } from '../clubs/ClubMark';
import { plural } from '../clubs/clubFormat';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { listContainer, listItem } from '../ui/motion';
import { ListControls, ShowMore } from './ListControls';
import { PersonCell } from './PersonCell';
import {
  DEFAULT_DIRECTORY_FILTERS,
  PAGE_SIZE,
  type DirectoryFilters,
  type DirectoryPerson,
} from './types';

interface DirectoryViewProps {
  people: DirectoryPerson[];
  clubs: Club[];
  activePlayerId: string;
  filters: DirectoryFilters;
  onFilters: (filters: DirectoryFilters) => void;
  savedPlayerId: string | null;
  sessionCountFor: (clubId: string) => number;
  onOpenPerson: (player: Player) => void;
  /** The signed-in admin's own club, whose money they may see. */
  ownClubId?: string;
  onOpenLedger: () => void;
}

const HEAD = 'px-3 py-2.5 text-2xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap';

function clubsText({ ownedClub, joinedClubs }: DirectoryPerson): string {
  if (joinedClubs.length === 0) return ownedClub ? ownedClub.name : 'No club yet';
  if (joinedClubs.length <= 2) return joinedClubs.map((c) => c.name).join(', ');
  return `${joinedClubs[0].name} and ${joinedClubs.length - 1} more`;
}

/** Site admin: everyone who has an account. No money here, on purpose. */
export const DirectoryView: React.FC<DirectoryViewProps> = ({
  people,
  clubs,
  activePlayerId,
  filters,
  onFilters,
  savedPlayerId,
  sessionCountFor,
  onOpenPerson,
  ownClubId,
  onOpenLedger,
}) => {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [visible, setVisible] = useState(PAGE_SIZE);

  const rows = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const byName = (a: DirectoryPerson, b: DirectoryPerson) => a.player.name.localeCompare(b.player.name);
    return people
      .filter((item) => {
        if (filters.clubId !== 'all' && !item.joinedIds.includes(filters.clubId)) return false;
        if (filters.role === 'owners' && !item.ownedClub) return false;
        if (filters.role === 'members' && item.ownedClub) return false;
        return (
          !q ||
          item.player.name.toLowerCase().includes(q) ||
          item.player.playerTag.toLowerCase().includes(q) ||
          item.joinedClubs.some((c) => c.name.toLowerCase().includes(q)) ||
          Boolean(item.ownedClub?.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (filters.sort === 'rating_desc') return b.player.ratingScore - a.player.ratingScore || byName(a, b);
        if (filters.sort === 'games_desc') return b.player.gamesPlayed - a.player.gamesPlayed || byName(a, b);
        if (filters.sort === 'clubs_desc') return b.joinedClubs.length - a.joinedClubs.length || byName(a, b);
        return byName(a, b);
      });
  }, [people, deferredQuery, filters]);

  const change = (updates: Partial<DirectoryFilters>) => {
    onFilters({ ...filters, ...updates });
    setVisible(PAGE_SIZE);
  };
  const shown = rows.slice(0, visible);
  const club = clubs.find((c) => c.id === filters.clubId);

  return (
    <div className="space-y-4">
      <ListControls
        query={query}
        onQuery={(q) => {
          setQuery(q);
          setVisible(PAGE_SIZE);
        }}
        placeholder="Search name, tag or club"
        resultLabel={`Show ${plural(rows.length, 'person', 'people')}`}
        fields={[
          {
            key: 'role',
            label: 'Role',
            value: filters.role,
            defaultValue: DEFAULT_DIRECTORY_FILTERS.role,
            onChange: (role) => change({ role: role as DirectoryFilters['role'] }),
            options: [
              { value: 'all', label: 'Everyone' },
              { value: 'owners', label: 'Club owners' },
              { value: 'members', label: 'Not an owner' },
            ],
          },
          {
            key: 'club',
            label: 'Club',
            value: filters.clubId,
            defaultValue: DEFAULT_DIRECTORY_FILTERS.clubId,
            onChange: (clubId) => change({ clubId }),
            options: [{ value: 'all', label: 'All clubs' }, ...clubs.map((c) => ({ value: c.id, label: c.name }))],
          },
          {
            key: 'sort',
            label: 'Sort by',
            value: filters.sort,
            defaultValue: DEFAULT_DIRECTORY_FILTERS.sort,
            onChange: (sort) => change({ sort: sort as DirectoryFilters['sort'] }),
            options: [
              { value: 'name_asc', label: 'Name' },
              { value: 'rating_desc', label: 'Highest rating' },
              { value: 'games_desc', label: 'Most matches' },
              { value: 'clubs_desc', label: 'Most clubs' },
            ],
          },
        ]}
      />

      {club && (
        <div className="surface p-4 flex flex-wrap items-center gap-x-3 gap-y-3">
          <ClubMark club={club} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{club.name}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Run by {club.clubOwnerName || 'the club owner'}, {plural(sessionCountFor(club.id), 'session')}
            </p>
          </div>
          {club.id === ownClubId && (
            <Button variant="tonal" onClick={onOpenLedger} className="max-sm:w-full">
              Open club ledger
            </Button>
          )}
        </div>
      )}

      <section aria-label="People" className="surface overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState size="inline" icon={<UserSearch />} title="Nobody matches">
            Try a shorter name, or clear the filters.
          </EmptyState>
        ) : (
          <>
            <motion.ul
              variants={listContainer}
              initial="hidden"
              animate="shown"
              className="md:hidden divide-y divide-slate-200/70 dark:divide-white/6"
            >
              {shown.map((item) => (
                <motion.li key={item.player.id} variants={listItem}>
                  <button
                    type="button"
                    onClick={() => onOpenPerson(item.player)}
                    className="w-full min-h-16 px-4 py-2.5 flex items-center gap-3 cursor-pointer transition-colors active:bg-slate-900/5 dark:active:bg-white/6 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-emerald-500/35"
                  >
                    <PersonCell
                      player={item.player}
                      isSelf={item.player.id === activePlayerId}
                      isOwner={Boolean(item.ownedClub)}
                      saved={savedPlayerId === item.player.id}
                      detail={`${item.player.playerTag}, ${clubsText(item)}`}
                    />
                    <ChevronRight className="size-5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  </button>
                </motion.li>
              ))}
            </motion.ul>

            <table className="hidden md:table w-full text-left">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/6">
                  <th className={`${HEAD} pl-5`}>Person</th>
                  <th className={HEAD}>Clubs</th>
                  <th className={`${HEAD} text-right`}>Rating</th>
                  <th className={`${HEAD} text-right`}>Won–lost</th>
                  <th className="w-12" aria-hidden="true" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                {shown.map((item) => (
                  <tr
                    key={item.player.id}
                    onClick={() => onOpenPerson(item.player)}
                    className="group h-16 cursor-pointer transition-colors hover:bg-slate-900/2.5 dark:hover:bg-white/3"
                  >
                    <td className="pl-5 pr-3 w-1/2 max-w-0">
                      <button
                        type="button"
                        className="flex max-w-full rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35"
                      >
                        <PersonCell
                          player={item.player}
                          isSelf={item.player.id === activePlayerId}
                          isOwner={Boolean(item.ownedClub)}
                          saved={savedPlayerId === item.player.id}
                        />
                      </button>
                    </td>
                    <td className="px-3 text-xs text-slate-600 dark:text-slate-400">
                      <span className="line-clamp-2">{clubsText(item)}</span>
                    </td>
                    <td className="px-3 text-right text-sm font-semibold font-mono text-slate-900 dark:text-white">
                      {item.player.ratingScore}
                    </td>
                    <td className="px-3 text-right text-sm font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.player.wins}–{item.player.losses}
                    </td>
                    <td className="pr-4 text-slate-400 dark:text-slate-500">
                      <ChevronRight
                        className="size-5 ml-auto transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ShowMore
              shown={shown.length}
              total={rows.length}
              onMore={() => setVisible((n) => n + PAGE_SIZE)}
              onAll={() => setVisible(rows.length)}
            />
          </>
        )}
      </section>
    </div>
  );
};
