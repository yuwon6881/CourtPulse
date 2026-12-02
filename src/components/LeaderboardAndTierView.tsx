import React, { useMemo, useState } from 'react';
import { ArrowDownUp, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadmintonMatch,
  Player,
  RankedPlayer,
  Session,
} from '../types';
import {
  BASE_PLAYER_RATING,
  computeSkillRatings,
  formatMatchSideLabel,
  getPlayerSideInMatch,
  isPlayerInMatch,
  sortMatchesNewestFirst,
} from '../utils/badmintonLogic';
import { SegmentedControl, StyledInput } from './ui/FormControls';
import { backdropClose } from '../utils/backdropClose';

interface LeaderboardAndTierViewProps {
  rankedPlayers: RankedPlayer[];
  matches?: BadmintonMatch[];
  sessions?: Session[];
  activePlayer?: Player | null;
  activeClubName?: string;
  onOpenProfileView?: (playerId?: string) => void;
}

type OrderDirection = 'top_first' | 'bottom_first';
type StandingsFormatFilter = 'all' | 'doubles' | 'singles';

interface StandingsRowPlayer extends RankedPlayer {
  displayWins: number;
  displayLosses: number;
  displayGames: number;
  displayWinRate: number;
  displayPointDiff: number;
  displayRating: number;
}

export const LeaderboardAndTierView: React.FC<LeaderboardAndTierViewProps> = ({
  rankedPlayers,
  matches = [],
  sessions = [],
  activePlayer = null,
  activeClubName,
  onOpenProfileView,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [formatFilter, setFormatFilter] =
    useState<StandingsFormatFilter>('all');
  const [orderDirection, setOrderDirection] =
    useState<OrderDirection>('top_first');
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);

  // Compute canonical #1 (top) to #N (bottom) standings for the selected format ('all' | 'doubles' | 'singles')
  const orderedTopToBottom = useMemo<StandingsRowPlayer[]>(() => {
    // Rating for one format: replay only that format's matches (partners and opponents matter)
    const formatSkillRatings =
      formatFilter === 'all'
        ? new Map<string, number>()
        : computeSkillRatings(
            matches.filter((m) => m.matchFormat === formatFilter),
            sessions
          );
    const rows: StandingsRowPlayer[] = rankedPlayers.map((p) => {
      if (formatFilter === 'all') {
        const wins = (p.singlesWins || 0) + (p.doublesWins || 0);
        const losses = (p.singlesLosses || 0) + (p.doublesLosses || 0);
        const games = wins + losses;
        const winRate = games > 0 ? (wins / games) * 100 : 0;
        return {
          ...p,
          displayWins: wins,
          displayLosses: losses,
          displayGames: games,
          displayWinRate: winRate,
          displayPointDiff: p.pointDiff,
          displayRating: p.ratingScore,
        };
      }

      const isDoubles = formatFilter === 'doubles';
      const wins = isDoubles ? p.doublesWins || 0 : p.singlesWins || 0;
      const losses = isDoubles ? p.doublesLosses || 0 : p.singlesLosses || 0;
      const games = wins + losses;
      const winRate = games > 0 ? (wins / games) * 100 : 0;

      const recordedPtsFor = isDoubles
        ? p.doublesPointsScored ?? 0
        : p.singlesPointsScored ?? 0;
      const recordedPtsAgainst = isDoubles
        ? p.doublesPointsConceded ?? 0
        : p.singlesPointsConceded ?? 0;

      const pointDiff = recordedPtsFor - recordedPtsAgainst;
      const formatRating = formatSkillRatings.get(p.id) ?? BASE_PLAYER_RATING;

      return {
        ...p,
        displayWins: wins,
        displayLosses: losses,
        displayGames: games,
        displayWinRate: winRate,
        displayPointDiff: pointDiff,
        displayRating: formatRating,
      };
    });

    rows.sort((a, b) => {
      if (formatFilter !== 'all') {
        if (b.displayRating !== a.displayRating) {
          return b.displayRating - a.displayRating;
        }
        if (b.displayWins !== a.displayWins) {
          return b.displayWins - a.displayWins;
        }
        if (b.displayWinRate !== a.displayWinRate) {
          return b.displayWinRate - a.displayWinRate;
        }
        if (b.displayPointDiff !== a.displayPointDiff) {
          return b.displayPointDiff - a.displayPointDiff;
        }
        return a.name.localeCompare(b.name);
      }
      return a.rank - b.rank;
    });

    return rows.map((row, idx) => ({
      ...row,
      rank: idx + 1,
    }));
  }, [rankedPlayers, formatFilter, matches, sessions]);

  const totalPlayers = orderedTopToBottom.length;

  const topPlayers = useMemo(
    () => orderedTopToBottom.slice(0, 3),
    [orderedTopToBottom]
  );

  // Bottom 3 players in standing sequence
  const bottomPlayers = useMemo(() => {
    if (totalPlayers < 4) return [];
    const count = Math.min(3, totalPlayers - 3);
    return orderedTopToBottom.slice(totalPlayers - count);
  }, [orderedTopToBottom, totalPlayers]);

  const myRankedProfile = useMemo(
    () =>
      activePlayer
        ? orderedTopToBottom.find((p) => p.id === activePlayer.id) || null
        : null,
    [orderedTopToBottom, activePlayer]
  );

  const displayedPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = orderedTopToBottom.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.playerTag.toLowerCase().includes(q)
      );
    });

    if (orderDirection === 'bottom_first') {
      return [...filtered].reverse();
    }
    return filtered;
  }, [orderedTopToBottom, searchQuery, orderDirection]);

  const getPlayerRecentMatches = (playerId: string) => {
    return sortMatchesNewestFirst(
      matches.filter((m) => {
        if (!isPlayerInMatch(m, playerId)) return false;
        if (formatFilter !== 'all' && m.matchFormat !== formatFilter) {
          return false;
        }
        return true;
      }),
      sessions
    ).slice(0, 5);
  };

  const getPositionLabel = (rank: number): string | null => {
    if (totalPlayers < 4) {
      if (rank === 1) return 'Top';
      if (rank === totalPlayers && totalPlayers > 1) return 'Bottom';
      return null;
    }
    if (rank === 1) return '1st · Top';
    if (rank === 2) return '2nd · Top 3';
    if (rank === 3) return '3rd · Top 3';
    if (rank === totalPlayers) return 'Last · Bottom';
    if (totalPlayers >= 6 && rank >= totalPlayers - 2) return 'Bottom 3';
    return null;
  };

  const formatLabel =
    formatFilter === 'all'
      ? 'Overall (Singles & Doubles)'
      : formatFilter === 'doubles'
      ? 'Doubles Only'
      : 'Singles Only';

  return (
    <div className="space-y-5">
      {/* Clean Header with Page-Wide Format Switcher & Your Standing */}
      <div className="flex flex-col gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/90">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display break-words">
              {activeClubName ? `${activeClubName} · Standings` : 'Club Standings'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {totalPlayers} {totalPlayers === 1 ? 'player' : 'players'}<span className="hidden sm:inline"> · {formatLabel}</span>
            </p>
          </div>

          <div className="w-full sm:w-auto shrink-0">
            <SegmentedControl
              size="sm"
              fullWidth
              className="sm:w-auto"
              options={[
                { value: 'all', label: 'All' },
                { value: 'doubles', label: 'Doubles' },
                { value: 'singles', label: 'Singles' },
              ]}
              value={formatFilter}
              onChange={setFormatFilter}
            />
          </div>
        </div>

        {myRankedProfile && (
          <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs min-w-0">
              <span className="text-slate-500 dark:text-slate-400 font-medium">You</span>
              <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                #{myRankedProfile.rank}/{totalPlayers}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                {myRankedProfile.displayRating} pts
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {myRankedProfile.displayWins}W–{myRankedProfile.displayLosses}L ({myRankedProfile.displayWinRate.toFixed(0)}%)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpandedPlayerId(myRankedProfile.id)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 whitespace-nowrap cursor-pointer shrink-0 min-h-11 sm:min-h-0 py-1"
            >
              Details →
            </button>
          </div>
        )}
      </div>

      {/* Top vs. Bottom At-a-Glance Comparison */}
      {!searchQuery.trim() && totalPlayers >= 4 && (
        <section
          aria-label="Top and Bottom Standings Snapshot"
          className="hidden sm:grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          {/* Top of the Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
                Top of the Table
              </h2>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium font-mono tabular-nums">
                #1 – #{topPlayers.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {topPlayers.map((p) => {
                const isSelf = activePlayer?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setExpandedPlayerId(p.id)}
                    className="w-full py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors rounded-lg px-1.5 -mx-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                        #{p.rank}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                          {p.name}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              · You
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        {p.displayWins}W–{p.displayLosses}L
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white w-10 text-right">
                        {p.displayRating}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom of the Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
                Bottom of the Table
              </h2>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 font-medium font-mono tabular-nums">
                #{bottomPlayers[0]?.rank} – #
                {bottomPlayers[bottomPlayers.length - 1]?.rank}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {bottomPlayers.map((p) => {
                const isSelf = activePlayer?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setExpandedPlayerId(p.id)}
                    className="w-full py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors rounded-lg px-1.5 -mx-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        #{p.rank}
                      </span>
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                          {p.name}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              · You
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        {p.displayWins}W–{p.displayLosses}L
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white w-10 text-right">
                        {p.displayRating}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Full Standings Table Section */}
      <section aria-label="Full Standings List" className="space-y-3">
        {/* Search & Top/Bottom Order Controls (single toggle row without overlapping double toggles) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="w-full sm:w-72">
            <StyledInput
              icon={<Search className="w-4 h-4" />}
              placeholder="Search player name or #tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              className="h-9 text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2 w-full sm:w-auto min-w-0">
            <span className="hidden sm:inline-flex text-xs font-medium text-slate-500 dark:text-slate-400 items-center gap-1 shrink-0 whitespace-nowrap">
              <ArrowDownUp className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            </span>
            <div className="w-full sm:w-auto min-w-0 max-w-full">
              <SegmentedControl
                size="sm"
                fullWidth
                className="sm:w-auto"
                options={[
                  { value: 'top_first', label: 'Top (#1 ↓)' },
                  {
                    value: 'bottom_first',
                    label: `Bottom (#${totalPlayers || 1} ↑)`,
                  },
                ]}
                value={orderDirection}
                onChange={setOrderDirection}
              />
            </div>
          </div>
        </div>

        {displayedPlayers.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-10 text-center shadow-xs space-y-2.5">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              No players match your search.
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="h-8 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Clear Search
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs">
            {/* Desktop & Tablet Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4 w-36">Rank</th>
                    <th className="py-3 px-4">Player</th>
                    <th className="py-3 px-4 text-right">
                      {formatFilter === 'all'
                        ? 'Record (W–L)'
                        : formatFilter === 'doubles'
                        ? 'Doubles (W–L)'
                        : 'Singles (W–L)'}
                    </th>
                    {formatFilter === 'all' && (
                      <th className="py-3 px-4 text-right">
                        Singles / Doubles
                      </th>
                    )}
                    <th className="py-3 px-4 text-right hidden md:table-cell">Form</th>
                    <th className="py-3 px-4 text-right">Win %</th>
                    <th className="py-3 px-4 text-right">Pt Diff</th>
                    <th className="py-3 px-4 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {displayedPlayers.map((p) => {
                    const isSelf = activePlayer?.id === p.id;
                    const isTopThree = p.rank <= 3;
                    const isBottomThree =
                      totalPlayers >= 6
                        ? p.rank >= totalPlayers - 2
                        : totalPlayers >= 2 && p.rank === totalPlayers;
                    const posLabel = getPositionLabel(p.rank);

                    return (
                      <tr
                        key={p.id}
                        onClick={() => setExpandedPlayerId(p.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelf
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/40 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/60'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              isTopThree
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : isBottomThree
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            #{p.rank}
                          </span>
                          {posLabel && (
                            <span
                              className={`ml-2 font-sans text-[11px] ${
                                isTopThree
                                  ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                  : 'font-medium text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {posLabel}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {p.name}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 font-mono ml-1.5">
                            {p.playerTag}
                          </span>
                          <span
                            className={`ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                              p.tier === 'S'
                                ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                                : p.tier === 'A'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : p.tier === 'B'
                                ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {p.tier}
                          </span>
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              · You
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <span className="font-medium">
                            {p.displayWins}W–{p.displayLosses}L
                          </span>{' '}
                          <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            ({p.displayGames}g)
                          </span>
                        </td>

                        {formatFilter === 'all' && (
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            <span>
                              S {p.singlesWins}–{p.singlesLosses}
                            </span>
                            <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span>
                              D {p.doublesWins}–{p.doublesLosses}
                            </span>
                          </td>
                        )}

                        <td className="py-3 px-4 text-right hidden md:table-cell whitespace-nowrap">
                          {p.recentForm.length > 0 ? (
                            <div className="inline-flex items-center justify-end gap-0.5 font-mono text-[10px]">
                              {p.recentForm.slice(0, 5).map((res, rIdx) => (
                                <span
                                  key={rIdx}
                                  className={`w-4 h-4 rounded font-bold inline-flex items-center justify-center ${
                                    res === 'W'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {res}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 dark:text-slate-600">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {p.displayWinRate.toFixed(0)}%
                        </td>

                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            p.displayPointDiff > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : p.displayPointDiff < 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {p.displayPointDiff > 0
                            ? `+${p.displayPointDiff}`
                            : p.displayPointDiff}
                        </td>

                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {p.displayRating}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact List (< sm) */}
            <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {displayedPlayers.map((p) => {
                const isSelf = activePlayer?.id === p.id;
                const isTopThree = p.rank <= 3;
                const posLabel = getPositionLabel(p.rank);

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setExpandedPlayerId(p.id)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelf
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 text-xs font-mono tabular-nums font-bold shrink-0 ${
                          isTopThree
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        #{p.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {p.name}
                          </span>
                          {isSelf && (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              · You
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {posLabel && (
                            <>
                              <span
                                className={`font-sans ${
                                  isTopThree
                                    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {posLabel}
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>
                            {p.displayWins}W–{p.displayLosses}L (
                            {p.displayWinRate.toFixed(0)}%)
                          </span>
                          {formatFilter === 'all' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                S {p.singlesWins}–{p.singlesLosses} / D{' '}
                                {p.doublesWins}–{p.doublesLosses}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="text-sm font-bold text-slate-900 dark:text-white block leading-tight">
                        {p.displayRating}
                      </span>
                      <span
                        className={`text-[11px] ${
                          p.displayPointDiff > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : p.displayPointDiff < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {p.displayPointDiff > 0
                          ? `+${p.displayPointDiff}`
                          : p.displayPointDiff}{' '}
                        diff
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Player Match Breakdown Modal */}
      <AnimatePresence>
        {expandedPlayerId &&
          (() => {
            const p = orderedTopToBottom.find(
              (item) => item.id === expandedPlayerId
            );
            if (!p) return null;
            const recentMatches = getPlayerRecentMatches(p.id);
            const singlesTotal = (p.singlesWins || 0) + (p.singlesLosses || 0);
            const singlesWinPct =
              singlesTotal > 0
                ? Math.round(((p.singlesWins || 0) / singlesTotal) * 100)
                : 0;
            const doublesTotal = (p.doublesWins || 0) + (p.doublesLosses || 0);
            const doublesWinPct =
              doublesTotal > 0
                ? Math.round(((p.doublesWins || 0) / doublesTotal) * 100)
                : 0;

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
                {...backdropClose(() => setExpandedPlayerId(null))}
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label={`${p.name} standings summary`}
                  initial={{ opacity: 0, scale: 0.96, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-slate-950/20 dark:shadow-black/60 max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden"
                >
                  {/* Mobile Drag Handle */}
                  <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0" aria-hidden="true">
                    <span className="w-9 h-1 rounded-full bg-slate-300/90 dark:bg-slate-700" />
                  </div>

                  <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800/90 flex items-start justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          #{p.rank} of {totalPlayers}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white break-words font-display">
                          {p.name}
                        </h3>
                        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {p.playerTag}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        {p.displayRating} pts · {p.displayWins}W–
                        {p.displayLosses}L ({p.displayWinRate.toFixed(0)}%)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedPlayerId(null)}
                      aria-label="Close modal"
                      className="w-9 h-9 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-4">
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 sm:gap-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 font-mono tabular-nums">
                      <div className="flex min-[420px]:block items-center justify-between gap-2">
                        <span className="text-[11px] font-sans font-medium text-slate-600 dark:text-slate-400 block">
                          Overall ({p.gamesPlayed}g)
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {p.wins}W–{p.losses}L ({p.winRate.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="flex min-[420px]:block items-center justify-between gap-2">
                        <span className="text-[11px] font-sans font-medium text-slate-600 dark:text-slate-400 block">
                          Singles ({singlesTotal}g)
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {p.singlesWins}W–{p.singlesLosses}L ({singlesWinPct}%)
                        </span>
                      </div>
                      <div className="flex min-[420px]:block items-center justify-between gap-2">
                        <span className="text-[11px] font-sans font-medium text-slate-600 dark:text-slate-400 block">
                          Doubles ({doublesTotal}g)
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {p.doublesWins}W–{p.doublesLosses}L ({doublesWinPct}%)
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                        Recent Matches ({recentMatches.length})
                      </span>

                      {recentMatches.length === 0 ? (
                        <p className="text-xs text-slate-600 dark:text-slate-400 py-4 text-center border border-slate-200/70 dark:border-slate-800 rounded-xl">
                          No recorded matches for {p.name} yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                          {recentMatches.map((m) => {
                            const side = getPlayerSideInMatch(m, p.id);
                            const inA = side === 'A';
                            const won =
                              (inA && m.winnerSide === 'A') ||
                              (!inA && m.winnerSide === 'B');
                            const sideA = formatMatchSideLabel(m, 'A');
                            const sideB = formatMatchSideLabel(m, 'B');
                            const matchSession = sessions.find(
                              (s) => s.id === m.sessionId
                            );
                            return (
                              <div
                                key={m.id}
                                className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 text-xs bg-white dark:bg-slate-900"
                              >
                                <div className="min-w-0 break-words">
                                  <span
                                    className={`font-semibold ${
                                      won
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-600 dark:text-slate-400'
                                    }`}
                                  >
                                    {won ? 'Won' : 'Lost'}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="mx-1.5 text-slate-300 dark:text-slate-700"
                                  >
                                    ·
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400 capitalize">
                                    {m.matchFormat}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="mx-1.5 text-slate-300 dark:text-slate-700"
                                  >
                                    ·
                                  </span>
                                  <span className="text-slate-800 dark:text-slate-200">
                                    {sideA} vs {sideB}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 font-mono tabular-nums">
                                  {matchSession && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {matchSession.sessionDate}
                                    </span>
                                  )}
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {m.scoreTeamA}–{m.scoreTeamB}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800/90 bg-slate-50/75 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
                    {onOpenProfileView ? (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = p.id;
                          setExpandedPlayerId(null);
                          onOpenProfileView(targetId);
                        }}
                        className="h-11 sm:h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        <span className="sm:hidden">View profile</span><span className="hidden sm:inline">View Full Profile</span>
                      </button>
                    ) : (
                      <div className="hidden sm:block" />
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedPlayerId(null)}
                      className="h-11 sm:h-9 px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
      </AnimatePresence>
    </div>
  );
};
