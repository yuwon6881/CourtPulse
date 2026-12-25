import React, { useDeferredValue, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronRight, UserSearch } from 'lucide-react';
import type { Club, Player } from '../../types';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { plural } from '../clubs/clubFormat';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { listContainer, listItem } from '../ui/motion';
import { LedgerSummary } from './LedgerSummary';
import { ListControls, ShowMore } from './ListControls';
import { PersonCell } from './PersonCell';
import { DEFAULT_LEDGER_FILTERS, PAGE_SIZE, type LedgerFilters } from './types';
import type { ClubMemberSummary, useClubLedger } from './useClubLedger';

interface LedgerViewProps {
  club: Club;
  clubLedger: ReturnType<typeof useClubLedger>;
  activePlayerId: string;
  filters: LedgerFilters;
  onFilters: (filters: LedgerFilters) => void;
  savedPlayerId: string | null;
  onOpenMember: (player: Player) => void;
}

const HEAD = 'px-3 py-2.5 text-2xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap';

export const LedgerView: React.FC<LedgerViewProps> = ({
  club,
  clubLedger,
  activePlayerId,
  filters,
  onFilters,
  savedPlayerId,
  onOpenMember,
}) => {
  const { ledger, summaries, counts } = clubLedger;
  const money = (n: number) => formatClubCurrency(n, club);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [visible, setVisible] = useState(PAGE_SIZE);

  const rows = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const byName = (a: ClubMemberSummary, b: ClubMemberSummary) => a.player.name.localeCompare(b.player.name);
    return summaries
      .filter((item) => {
        if (filters.show === 'owing' && item.totalUnpaid <= 0 && item.totalPending <= 0) return false;
        if (filters.show === 'perks' && !item.hasClubPerks) return false;
        return !q || item.player.name.toLowerCase().includes(q) || item.player.playerTag.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const due = b.totalUnpaid - a.totalUnpaid;
        const pending = b.totalPending - a.totalPending;
        if (filters.sort === 'due_desc') return due || pending || byName(a, b);
        if (filters.sort === 'pending_desc') return pending || due || byName(a, b);
        if (filters.sort === 'received_desc') return b.totalReceived - a.totalReceived || byName(a, b);
        if (filters.sort === 'rating_desc') return b.player.ratingScore - a.player.ratingScore || byName(a, b);
        return byName(a, b);
      });
  }, [summaries, deferredQuery, filters]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (sum, s) => ({
          received: sum.received + s.totalReceived,
          pending: sum.pending + s.totalPending,
          unpaid: sum.unpaid + s.totalUnpaid,
        }),
        { received: 0, pending: 0, unpaid: 0 }
      ),
    [rows]
  );

  const change = (updates: Partial<LedgerFilters>) => {
    onFilters({ ...filters, ...updates });
    setVisible(PAGE_SIZE);
  };

  const perks = ({ clubWallet }: ClubMemberSummary) =>
    [
      clubWallet.waiveAllFees ? 'VIP, plays free' : '',
      clubWallet.freeSessionPasses > 0 ? plural(clubWallet.freeSessionPasses, 'free pass', 'free passes') : '',
      clubWallet.creditBalance > 0 ? `${money(clubWallet.creditBalance)} credit` : '',
    ]
      .filter(Boolean)
      .join(', ');

  const balance = (item: ClubMemberSummary) => {
    const { totalUnpaid, totalPending, unpaidCount, pendingCount, paidSessionsCount } = item;
    if (totalUnpaid <= 0 && totalPending <= 0) {
      return (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {paidSessionsCount > 0 ? 'All paid' : 'No bills yet'}
        </span>
      );
    }
    return (
      <span className="block">
        <span
          className={`block text-sm font-bold font-mono ${
            totalUnpaid > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-blue-700 dark:text-blue-300'
          }`}
        >
          {money(totalUnpaid > 0 ? totalUnpaid : totalPending)}
        </span>
        {/* On a phone the two counts take a line each, so the name keeps its room */}
        <span className="block text-2xs text-slate-500 dark:text-slate-400 max-sm:max-w-24 sm:whitespace-nowrap">
          {unpaidCount > 0 && (
            <span className="whitespace-nowrap">
              {unpaidCount} unpaid{pendingCount > 0 ? ', ' : ''}
            </span>
          )}{' '}
          {pendingCount > 0 && <span className="whitespace-nowrap">{pendingCount} to confirm</span>}
        </span>
      </span>
    );
  };

  const shown = rows.slice(0, visible);
  const narrowed = rows.length > 0 && rows.length < summaries.length;

  return (
    <div className="space-y-5">
      <LedgerSummary
        owed={ledger.clubUnpaidTotal}
        owedBy={counts.owingOnly}
        toConfirm={ledger.clubPendingTotal}
        toConfirmFrom={counts.pendingOnly}
        collected={ledger.clubReceivedTotal}
        collectedShares={ledger.clubSettledSharesCount}
        money={money}
      />

      <ListControls
        query={query}
        onQuery={(q) => {
          setQuery(q);
          setVisible(PAGE_SIZE);
        }}
        placeholder="Search members"
        resultLabel={`Show ${plural(rows.length, 'member')}`}
        fields={[
          {
            key: 'show',
            label: 'Show',
            value: filters.show,
            defaultValue: DEFAULT_LEDGER_FILTERS.show,
            onChange: (show) => change({ show: show as LedgerFilters['show'] }),
            options: [
              { value: 'all', label: 'All members' },
              { value: 'owing', label: `Owing or to confirm (${counts.owingOrPending})` },
              { value: 'perks', label: `Credit, passes, VIP (${counts.perks})` },
            ],
          },
          {
            key: 'sort',
            label: 'Sort by',
            value: filters.sort,
            defaultValue: DEFAULT_LEDGER_FILTERS.sort,
            onChange: (sort) => change({ sort: sort as LedgerFilters['sort'] }),
            options: [
              { value: 'due_desc', label: 'Owes most' },
              { value: 'pending_desc', label: 'To confirm first' },
              { value: 'received_desc', label: 'Paid most' },
              { value: 'rating_desc', label: 'Highest rating' },
              { value: 'name_asc', label: 'Name' },
            ],
          },
        ]}
      />

      <section aria-label="Members and balances" className="surface overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState size="inline" icon={<UserSearch />} title={summaries.length === 0 ? 'No members yet' : 'Nobody matches'}>
            {summaries.length === 0
              ? 'Share your invite link from the club’s page.'
              : 'Try a shorter name, or clear the filters.'}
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
                    onClick={() => onOpenMember(item.player)}
                    className="w-full min-h-16 pl-4 pr-3 py-2.5 flex items-center gap-2.5 cursor-pointer transition-colors active:bg-slate-900/5 dark:active:bg-white/6 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-emerald-500/35"
                  >
                    <PersonCell
                      player={item.player}
                      isOwner={item.isClubOwner}
                      saved={savedPlayerId === item.player.id}
                      detail={
                        perks(item) ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{perks(item)}</span>
                        ) : undefined
                      }
                    />
                    <span className="shrink-0 text-right">{balance(item)}</span>
                    <ChevronRight className="size-5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  </button>
                </motion.li>
              ))}
            </motion.ul>

            <table className="hidden md:table w-full text-left">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/6">
                  <th className={`${HEAD} pl-5`}>Member</th>
                  <th className={`${HEAD} text-right max-lg:hidden`}>Rating</th>
                  <th className={`${HEAD} text-right max-lg:hidden`}>Sessions</th>
                  <th className={HEAD}>Credit and passes</th>
                  <th className={`${HEAD} text-right`}>Paid</th>
                  <th className={`${HEAD} text-right`}>Owes</th>
                  <th className={HEAD}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                {shown.map((item) => (
                  <tr
                    key={item.player.id}
                    onClick={() => onOpenMember(item.player)}
                    className="h-16 cursor-pointer transition-colors hover:bg-slate-900/2.5 dark:hover:bg-white/3"
                  >
                    {/* The name gives way first, so the amounts and the button are always on screen */}
                    <td className="pl-5 pr-3 w-full max-w-0">
                      <PersonCell
                        player={item.player}
                        isSelf={item.player.id === activePlayerId}
                        isOwner={item.isClubOwner}
                        saved={savedPlayerId === item.player.id}
                      />
                    </td>
                    <td className="px-3 text-right text-sm font-mono text-slate-600 dark:text-slate-400 max-lg:hidden">
                      {item.player.ratingScore}
                    </td>
                    <td className="px-3 text-right text-sm font-mono text-slate-600 dark:text-slate-400 max-lg:hidden">
                      {item.sessionsAttendedCount}
                    </td>
                    <td className="px-3 text-xs">
                      {perks(item) ? (
                        <span className="block lg:min-w-44 font-semibold text-emerald-700 dark:text-emerald-400">
                          {perks(item)}
                        </span>
                      ) : (
                        <span className="sr-only">None</span>
                      )}
                    </td>
                    <td className="px-3 text-right text-sm font-mono text-slate-900 dark:text-white">
                      {money(item.totalReceived)}
                    </td>
                    <td className="px-3 text-right">{balance(item)}</td>
                    <td className="pl-3 pr-4 text-right">
                      <Button
                        size="sm"
                        variant={item.totalUnpaid > 0 || item.totalPending > 0 ? 'tonal' : 'ghost'}
                        aria-label={`Open ${item.player.name}’s payments`}
                      >
                        {item.totalPending > 0 ? 'Review' : item.totalUnpaid > 0 ? 'Settle' : 'Open'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {narrowed && (
                <tfoot>
                  <tr className="h-12 border-t border-slate-200/70 dark:border-white/6 text-xs font-semibold text-slate-900 dark:text-white">
                    <td className="pl-5 pr-3">{plural(rows.length, 'member')} shown</td>
                    <td className="max-lg:hidden" />
                    <td className="max-lg:hidden" />
                    <td />
                    <td className="px-3 text-right font-mono">{money(totals.received)}</td>
                    <td className="px-3 text-right font-mono">{money(totals.unpaid)}</td>
                    <td className="pl-3 pr-4 text-right text-2xs font-normal text-slate-500 dark:text-slate-400">
                      {totals.pending > 0 ? `${money(totals.pending)} to confirm` : ''}
                    </td>
                  </tr>
                </tfoot>
              )}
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
