import React, { useMemo, useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Search, Trophy } from 'lucide-react';
import { BadmintonMatch, Player, RankedPlayer, Session } from '../types';
import {
  BASE_PLAYER_RATING,
  computeSkillRatings,
  getMatchSidePlayers,
  isPlayerInMatch,
  sortMatchesNewestFirst,
} from '../utils/badmintonLogic';
import { plural } from './profile/profileFormat';
import { PlayerSummaryDialog } from './standings/PlayerSummaryDialog';
import { StandingsHero } from './standings/StandingsHero';
import { StandingsList, StandingsTable } from './standings/StandingsList';
import type { StandingsFormat, StandingsRow } from './standings/standingsTypes';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { SegmentedControl, StyledInput } from './ui/FormControls';
import { PageHeader } from './ui/PageHeader';

interface LeaderboardAndTierViewProps {
  rankedPlayers: RankedPlayer[];
  matches?: BadmintonMatch[];
  sessions?: Session[];
  activePlayer?: Player | null;
  activeClubName?: string;
  onOpenProfileView?: (playerId?: string) => void;
}

type OrderDirection = 'top_first' | 'bottom_first';

const FORMAT_OPTIONS: { value: StandingsFormat; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'doubles', label: 'Doubles' },
  { value: 'singles', label: 'Singles' },
];
const FORM_LENGTH = 5;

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
    useState<StandingsFormat>('all');
  const [orderDirection, setOrderDirection] =
    useState<OrderDirection>('top_first');
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);

  // Compute canonical #1 (top) to #N (bottom) standings for the selected format ('all' | 'doubles' | 'singles')
  const orderedTopToBottom = useMemo<StandingsRow[]>(() => {
    // Rating for one format: replay only that format's matches (partners and opponents matter)
    const formatSkillRatings =
      formatFilter === 'all'
        ? new Map<string, number>()
        : computeSkillRatings(
            matches.filter((m) => m.matchFormat === formatFilter),
            sessions
          );
    // Latest results in this format, collected newest first
    const formByPlayer = new Map<string, ('W' | 'L')[]>();
    if (formatFilter !== 'all') {
      sortMatchesNewestFirst(
        matches.filter((m) => m.matchFormat === formatFilter),
        sessions
      ).forEach((m) => {
        (['A', 'B'] as const).forEach((side) => {
          getMatchSidePlayers(m, side).forEach(({ id }) => {
            const form = formByPlayer.get(id) ?? [];
            if (form.length < FORM_LENGTH) form.push(m.winnerSide === side ? 'W' : 'L');
            formByPlayer.set(id, form);
          });
        });
      });
    }
    const rows: StandingsRow[] = rankedPlayers.map((p) => {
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
          displayForm: p.recentForm.slice(-FORM_LENGTH),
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
        displayForm: [...(formByPlayer.get(p.id) ?? [])].reverse(),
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

  // The podium holds people who have actually played: the top three, or fewer in a young club.
  const podiumPlayers = useMemo(() => {
    const firstUnplayed = orderedTopToBottom.slice(0, 3).findIndex((p) => p.displayGames === 0);
    const top = orderedTopToBottom.slice(0, firstUnplayed === -1 ? 3 : firstUnplayed);
    return top.length >= 2 ? top : [];
  }, [orderedTopToBottom]);
  const nobodyPlayed = orderedTopToBottom.every((p) => p.displayGames === 0);

  const isSearching = searchQuery.trim().length > 0;
  const showPodium = podiumPlayers.length > 0 && !isSearching;
  // Phones read the podium and carry on from there; the table keeps every row for comparison.
  const listPlayers = showPodium
    ? displayedPlayers.filter((p) => p.rank > podiumPlayers.length)
    : displayedPlayers;

  const expandedPlayer = expandedPlayerId
    ? orderedTopToBottom.find((item) => item.id === expandedPlayerId) ?? null
    : null;

  const rowProps = {
    viewerId: activePlayer?.id,
    orderKey: `${formatFilter}-${orderDirection}`,
    ranked: !nobodyPlayed,
    onSelect: setExpandedPlayerId,
  };
  const topFirst = orderDirection === 'top_first';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Standings"
        subtitle={activeClubName ?? plural(totalPlayers, 'player')}
      >
        <SegmentedControl
          fullWidth
          className="md:w-auto! md:inline-flex"
          options={FORMAT_OPTIONS}
          value={formatFilter}
          onChange={setFormatFilter}
        />
      </PageHeader>

      {nobodyPlayed ? (
        <EmptyState
          icon={<Trophy />}
          title={formatFilter === 'all' ? 'No matches yet' : `No ${formatFilter} matches yet`}
        >
          Everyone starts on {BASE_PLAYER_RATING}. Log a match from a session and the ranking takes shape here.
        </EmptyState>
      ) : (
        showPodium && (
          <StandingsHero
            rows={orderedTopToBottom}
            podium={podiumPlayers}
            viewer={myRankedProfile}
            format={formatFilter}
            onSelect={setExpandedPlayerId}
          />
        )
      )}

      <section aria-labelledby="standings-list-heading" className="space-y-3">
        <h2 id="standings-list-heading" className="sr-only">
          All players
        </h2>
        <div className="flex items-center justify-between gap-2">
          <StyledInput
            aria-label="Search players"
            icon={<Search className="size-4" />}
            placeholder="Search name or tag"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            containerClassName="flex-1 sm:flex-none sm:w-72 min-w-0"
          />
          <Button
            icon={topFirst ? <ArrowDownWideNarrow /> : <ArrowUpNarrowWide />}
            onClick={() => setOrderDirection(topFirst ? 'bottom_first' : 'top_first')}
            title={topFirst ? 'Show the lowest rating first' : 'Show the highest rating first'}
            className="shrink-0 max-sm:px-3.5"
          >
            <span className="max-sm:sr-only">{topFirst ? 'Highest first' : 'Lowest first'}</span>
          </Button>
        </div>

        {displayedPlayers.length === 0 ? (
          <EmptyState
            icon={<Search />}
            title={isSearching ? 'No one by that name' : 'No players yet'}
            action={isSearching && <Button onClick={() => setSearchQuery('')}>Clear search</Button>}
          >
            {isSearching ? 'Try a first name, or the number in their tag.' : 'Members appear here once they join the club.'}
          </EmptyState>
        ) : (
          <>
            {listPlayers.length > 0 && (
              <div className="md:hidden">
                <StandingsList rows={listPlayers} {...rowProps} />
              </div>
            )}
            <div className="hidden md:block">
              <StandingsTable
                rows={displayedPlayers}
                caption={`Standings, ${formatFilter === 'all' ? 'singles and doubles' : `${formatFilter} only`}`}
                {...rowProps}
              />
            </div>
          </>
        )}
      </section>

      <PlayerSummaryDialog
        player={expandedPlayer}
        totalPlayers={totalPlayers}
        format={formatFilter}
        recentMatches={expandedPlayer ? getPlayerRecentMatches(expandedPlayer.id) : []}
        sessions={sessions}
        onClose={() => setExpandedPlayerId(null)}
        onOpenProfile={
          onOpenProfileView &&
          ((playerId) => {
            setExpandedPlayerId(null);
            onOpenProfileView(playerId);
          })
        }
      />
    </div>
  );
};
