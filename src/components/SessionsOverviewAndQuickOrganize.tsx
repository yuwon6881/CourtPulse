import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CheckCircle2, Copy, History, Plus, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadmintonMatch,
  CloneSessionOverrides,
  Club,
  PermissionTier,
  Player,
  RsvpStatus,
  Session,
  SessionRsvp,
} from '../types';
import {
  getSessionDateDisplay,
  getSessionEndTimestampMs,
  isSessionCompletedOrPast,
  TapRsvpResult,
} from '../utils/badmintonLogic';
import { resolveClubTimeZone } from '../utils/clubTime';
import { estimateShuttlesFromHistory } from '../utils/sessionDefaults';
import { doesPastSessionNeedAction, filterPastSessions, HistoryFilterMode } from '../utils/sessionFlowHelpers';
import { filterUpcomingSessions } from '../utils/sessionQoLHelpers';
import { copyTextReliable, createOrReuseShortInviteUrl } from '../utils/shortInvite';
import { ActionResult } from '../utils/walletLedger';
import { NextGameHero } from './sessions/NextGameHero';
import { PastSessionRow } from './sessions/PastSessionRow';
import { SessionFormDialog } from './sessions/SessionFormDialog';
import { describeUpcomingSession, pickNextGame } from './sessions/upcomingSession';
import { UpcomingSessionCard } from './sessions/UpcomingSessionCard';
import { Button, IconButton } from './ui/Button';
import { ChoiceChips } from './ui/ChoiceChips';
import { EmptyState } from './ui/EmptyState';
import { ConfirmModal, FormAlertBanner, SegmentedControl, StyledInput } from './ui/FormControls';
import { hapticTap, listContainer, SPRING } from './ui/motion';
import { PageHeader, SectionHeader } from './ui/PageHeader';
import { TabPanel } from './ui/TabPanel';
import { Toast } from './ui/Toast';

interface SessionsOverviewAndQuickOrganizeProps {
  activeClub: Club;
  clubs?: Club[];
  isAllClubsFilter?: boolean;
  clubSelectorVisible?: boolean;
  sessions: Session[];
  rsvps: SessionRsvp[];
  matches: BadmintonMatch[];
  activePlayer: Player | null;
  isAdmin: boolean;
  permissionTier?: PermissionTier;
  onCreateSession: (
    sessionData: Omit<Session, 'id' | 'ownerId'>
  ) => Promise<Session | undefined>;
  onTapRsvp?: (
    sessionId: string,
    player: Player,
    status: RsvpStatus,
    penaltyPercent?: number,
    guestCount?: number
  ) => Promise<TapRsvpResult>;
  onOpenSessionDetail: (sessionId: string, openPayInfo?: boolean) => void;
  onOpenMatchScorerForSession: (sessionId: string) => void;
  onCloneNextWeekSession: (
    session: Session,
    overrides?: CloneSessionOverrides
  ) => Promise<Session | undefined>;
  onDeleteSession?: (sessionId: string) => Promise<ActionResult | void>;
}

type Section = 'upcoming' | 'going' | 'history';

const PAGE_SIZE = 12;
const SEARCH_FROM = 6;

interface ListView {
  playerId?: string;
  section: Section;
  historyFilter: HistoryFilterMode;
  visibleUpcoming: number;
  visiblePast: number;
}

/** Opening a session replaces this view, so what was on show is kept here for the way back. */
let lastView: ListView | null = null;

function remembered(playerId?: string): ListView {
  return lastView && lastView.playerId === playerId
    ? lastView
    : { playerId, section: 'upcoming', historyFilter: 'all', visibleUpcoming: PAGE_SIZE, visiblePast: PAGE_SIZE };
}

export const SessionsOverviewAndQuickOrganize: React.FC<
  SessionsOverviewAndQuickOrganizeProps
> = ({
  activeClub,
  clubs = [],
  isAllClubsFilter = false,
  clubSelectorVisible = false,
  sessions,
  rsvps,
  matches,
  activePlayer,
  isAdmin,
  permissionTier = 'user',
  onCreateSession,
  onTapRsvp,
  onOpenSessionDetail,
  onOpenMatchScorerForSession,
  onCloneNextWeekSession,
  onDeleteSession,
}) => {
  // Club owners (for the club they own) and site admins (in Admin view) can schedule or repeat sessions.
  const canManageClub = (club: Club): boolean => {
    if (!activePlayer || permissionTier === 'user') return false;
    if (permissionTier === 'admin' || isAdmin) return true;
    return club.clubOwnerPlayerId === activePlayer.id;
  };

  const ownedClub: Club | null = useMemo(() => {
    if (!activePlayer || permissionTier === 'user') return null;
    if (permissionTier === 'admin') {
      return activeClub;
    }
    return (
      clubs.find((c) => c.clubOwnerPlayerId === activePlayer.id) ||
      (activeClub.clubOwnerPlayerId === activePlayer.id ? activeClub : null)
    );
  }, [clubs, activeClub, activePlayer, permissionTier]);

  const canScheduleSession = Boolean(
    ownedClub &&
      (permissionTier === 'admin' ||
        isAllClubsFilter ||
        activeClub.id === ownedClub.id)
  );

  const [section, setSection] = useState<Section>(() => remembered(activePlayer?.id).section);
  const [upcomingSearch, setUpcomingSearch] = useState('');
  const [openSpotsOnly, setOpenSpotsOnly] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilterMode>(() => remembered(activePlayer?.id).historyFilter);
  const [visibleUpcoming, setVisibleUpcoming] = useState(() => remembered(activePlayer?.id).visibleUpcoming);
  const [visiblePast, setVisiblePast] = useState(() => remembered(activePlayer?.id).visiblePast);
  useEffect(() => {
    lastView = { playerId: activePlayer?.id, section, historyFilter, visibleUpcoming, visiblePast };
  }, [activePlayer?.id, section, historyFilter, visibleUpcoming, visiblePast]);

  // `source` is the session being repeated; null schedules a new one.
  const [form, setForm] = useState<{ open: boolean; source: Session | null }>({ open: false, source: null });
  const [published, setPublished] = useState<Session | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Session | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Indexed once, so each card looks up its club, answers and matches directly.
  const { clubById, rsvpsBySessionId, matchesBySessionId } = useMemo(() => {
    const group = <T extends { sessionId: string }>(rows: T[]) => {
      const map = new Map<string, T[]>();
      for (const row of rows) {
        const list = map.get(row.sessionId);
        if (list) list.push(row);
        else map.set(row.sessionId, [row]);
      }
      return map;
    };
    return {
      clubById: new Map(clubs.map((c) => [c.id, c])),
      rsvpsBySessionId: group(rsvps),
      matchesBySessionId: group(matches),
    };
  }, [clubs, rsvps, matches]);
  const clubOf = (session: Session): Club => clubById.get(session.clubId) || activeClub;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Session times are wall-clock in the session's CLUB zone, not the viewer's device zone
  const { futureSessions, pastSessions } = useMemo(() => {
    const zoneOf = (s: Session) => resolveClubTimeZone(clubById.get(s.clubId)?.timezone);
    const byEnd = (direction: 1 | -1) => (a: Session, b: Session) => {
      const tA = getSessionEndTimestampMs(a, zoneOf(a));
      const tB = getSessionEndTimestampMs(b, zoneOf(b));
      if (tA !== null && tB !== null && tA !== tB) return (tA - tB) * direction;
      return a.sessionDate.localeCompare(b.sessionDate) * direction;
    };
    const past = sessions.filter((s) => isSessionCompletedOrPast(s, nowMs, zoneOf(s)));
    const pastIds = new Set(past.map((s) => s.id));
    return {
      futureSessions: sessions.filter((s) => !pastIds.has(s.id)).sort(byEnd(1)),
      pastSessions: past.sort(byEnd(-1)),
    };
  }, [sessions, nowMs, clubById]);

  const goingCount = useMemo(
    () =>
      futureSessions.filter((s) =>
        (rsvpsBySessionId.get(s.id) || []).some((r) => r.playerId === activePlayer?.id && r.status === 'going')
      ).length,
    [futureSessions, rsvpsBySessionId, activePlayer?.id]
  );

  const shownFuture = useMemo(
    () =>
      filterUpcomingSessions(futureSessions, {
        query: upcomingSearch,
        joinedOnly: section === 'going',
        spotsOpenOnly: openSpotsOnly,
        activePlayerId: activePlayer?.id ?? null,
        rsvpsBySessionId,
        clubById,
        fallbackClub: activeClub,
      }),
    [futureSessions, upcomingSearch, section, openSpotsOnly, activePlayer?.id, rsvpsBySessionId, clubById, activeClub]
  );

  const historyContext = {
    activePlayerId: activePlayer?.id ?? null,
    rsvpsBySessionId,
    clubById,
    canManageClub,
    fallbackClub: activeClub,
  };
  const needsActionCount = useMemo(
    () => pastSessions.filter((s) => doesPastSessionNeedAction(s, historyContext)).length,
    [pastSessions, activePlayer?.id, rsvpsBySessionId, clubById, activeClub, permissionTier, isAdmin]
  );
  const shownPast = useMemo(
    () => filterPastSessions(pastSessions, { ...historyContext, query: historySearch, filter: historyFilter }),
    [
      pastSessions,
      historySearch,
      historyFilter,
      activePlayer?.id,
      rsvpsBySessionId,
      clubById,
      activeClub,
      permissionTier,
      isAdmin,
    ]
  );

  const filteringUpcoming = Boolean(upcomingSearch.trim()) || openSpotsOnly;
  const upcomingViews = shownFuture.map((session) => {
    const club = clubOf(session);
    return describeUpcomingSession({
      session,
      club,
      rsvps: rsvpsBySessionId.get(session.id) || [],
      activePlayer,
      nowMs,
      canManage: canManageClub(club),
      usualShuttles: estimateShuttlesFromHistory(sessions, session.clubId, session.id),
      canAnswer: Boolean(onTapRsvp),
    });
  });
  // Searching shows a plain list of results; otherwise one game leads the page.
  const nextGame = filteringUpcoming ? null : pickNextGame(upcomingViews);
  const otherUpcoming = upcomingViews.filter((view) => view !== nextGame);

  // Completed sessions read as a statement: one card per month.
  const pastByMonth = useMemo(() => {
    const months: { key: string; label: string; sessions: Session[] }[] = [];
    for (const session of shownPast.slice(0, visiblePast)) {
      const key = session.sessionDate.slice(0, 7);
      const last = months[months.length - 1];
      if (last?.key === key) {
        last.sessions.push(session);
        continue;
      }
      const [year, month] = key.split('-').map(Number);
      months.push({
        key,
        label:
          year && month
            ? new Date(year, month - 1, 15).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
            : 'Date to be confirmed',
        sessions: [session],
      });
    }
    return months;
  }, [shownPast, visiblePast]);

  const formClub = form.source ? clubOf(form.source) : ownedClub;
  const canUseForm = Boolean(formClub && (form.source ? canManageClub(formClub) : canScheduleSession));
  const closeForm = () => setForm((prev) => ({ ...prev, open: false }));

  const join = async (session: Session) => {
    if (!onTapRsvp || !activePlayer || joiningId) return;
    setJoinError(null);
    setJoiningId(session.id);
    try {
      const res = await onTapRsvp(session.id, activePlayer, 'going', 100, 0);
      if (res.ok) hapticTap([10, 40, 14]);
      else setJoinError(res.reason);
    } finally {
      setJoiningId(null);
    }
  };

  const copyInvite = async (session: Session) => {
    // Just the link: the full group-chat message lives on the session page
    const club = clubOf(session);
    const ok = await copyTextReliable(createOrReuseShortInviteUrl({ clubId: club.id, session, club }));
    if (ok) {
      hapticTap();
      setNotice('Invite link copied');
    }
  };

  const upcomingHandlers = (session: Session) => ({
    showClubName: isAllClubsFilter,
    joining: joiningId === session.id,
    onOpen: () => onOpenSessionDetail(session.id),
    onJoin: () => void join(session),
    onCopyInvite: () => void copyInvite(session),
    onRepeat: () => setForm({ open: true, source: session }),
  });

  const newSessionButton = canScheduleSession && ownedClub && (
    <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, source: null })}>
      New session
    </Button>
  );

  const canRemovePast = permissionTier === 'admin' && Boolean(onDeleteSession);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions"
        subtitle={
          clubSelectorVisible ? undefined : isAllClubsFilter ? `All ${clubs.length} of your clubs` : activeClub.name
        }
        actions={newSessionButton}
      >
        <SegmentedControl
          fullWidth
          className="sm:max-w-md"
          options={[
            { value: 'upcoming', label: 'Upcoming', count: futureSessions.length },
            { value: 'going', label: 'Going', count: goingCount },
            { value: 'history', label: 'Completed', count: pastSessions.length },
          ]}
          value={section}
          onChange={setSection}
        />
      </PageHeader>

      <AnimatePresence initial={false}>
        {published && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={SPRING.soft}
            role="status"
            className="surface p-4 flex flex-wrap items-center gap-x-3 gap-y-3"
          >
            <span className="size-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-100/80 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                {published.title} is published
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                {getSessionDateDisplay(published.sessionDate).compactLabel}, {published.startTime}–{published.endTime}{' '}
                at {published.venue}. Share the invite so players can join.
              </p>
            </div>
            <div className="flex items-center gap-2 max-sm:w-full">
              <Button
                variant="tonal"
                className="max-sm:flex-1"
                icon={notice ? <Check /> : <Copy />}
                onClick={() => void copyInvite(published)}
              >
                {notice ? 'Copied' : 'Copy invite'}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setPublished(null);
                  onOpenSessionDetail(published.id);
                }}
              >
                Open
              </Button>
              <IconButton label="Dismiss" onClick={() => setPublished(null)}>
                <X />
              </IconButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <FormAlertBanner
        variant="error"
        message={joinError}
        onDismiss={() => setJoinError(null)}
      />

      <TabPanel id={section}>
        {section !== 'history' ? (
          <section aria-label="Upcoming sessions" className="space-y-6">
            {nextGame && <NextGameHero key={nextGame.session.id} view={nextGame} {...upcomingHandlers(nextGame.session)} />}

            {(futureSessions.length >= SEARCH_FROM || filteringUpcoming) && (
              <div className="flex items-center gap-2">
                <StyledInput
                  containerClassName="flex-1 min-w-0 sm:max-w-sm"
                  icon={<Search className="size-4" />}
                  placeholder="Search sessions"
                  aria-label="Search upcoming sessions"
                  value={upcomingSearch}
                  onChange={(e) => setUpcomingSearch(e.target.value)}
                  onClear={() => setUpcomingSearch('')}
                />
                <Button
                  variant={openSpotsOnly ? 'tonal' : 'secondary'}
                  aria-pressed={openSpotsOnly}
                  icon={openSpotsOnly ? <Check /> : undefined}
                  onClick={() => setOpenSpotsOnly((prev) => !prev)}
                >
                  Open spots
                </Button>
              </div>
            )}

            {upcomingViews.length === 0 ? (
              <EmptyState
                icon={<CalendarDays />}
                title={
                  filteringUpcoming
                    ? 'No sessions match'
                    : section === 'going'
                    ? "You're not in any session yet"
                    : 'No sessions coming up'
                }
                action={
                  filteringUpcoming ? (
                    <Button
                      onClick={() => {
                        setUpcomingSearch('');
                        setOpenSpotsOnly(false);
                      }}
                    >
                      Clear search
                    </Button>
                  ) : section === 'going' && futureSessions.length > 0 ? (
                    <Button variant="tonal" onClick={() => setSection('upcoming')}>
                      See {futureSessions.length} upcoming
                    </Button>
                  ) : pastSessions.length > 0 ? (
                    <Button onClick={() => setSection('history')}>See completed sessions</Button>
                  ) : undefined
                }
              >
                {filteringUpcoming
                  ? 'Try another word, or include full sessions.'
                  : section === 'going' && futureSessions.length > 0
                  ? 'Join a session and it shows up here with your cancel deadline.'
                  : canScheduleSession
                  ? 'Create a session and share the invite link to fill the court.'
                  : 'New sessions appear here as soon as your host publishes them.'}
              </EmptyState>
            ) : (
              otherUpcoming.length > 0 && (
                <div className="space-y-3">
                  {nextGame && (
                    <SectionHeader
                      title={section === 'going' ? 'Also going' : 'More sessions'}
                      count={otherUpcoming.length}
                    />
                  )}
                  <motion.ul
                    variants={listContainer}
                    initial="hidden"
                    animate="shown"
                    className="grid gap-3 sm:gap-4 lg:grid-cols-2"
                  >
                    {otherUpcoming.slice(0, visibleUpcoming).map((view) => (
                      <UpcomingSessionCard key={view.session.id} view={view} {...upcomingHandlers(view.session)} />
                    ))}
                  </motion.ul>
                  {otherUpcoming.length > visibleUpcoming && (
                    <div className="pt-1 flex justify-center">
                      <Button onClick={() => setVisibleUpcoming((prev) => prev + PAGE_SIZE)}>
                        Show {Math.min(PAGE_SIZE, otherUpcoming.length - visibleUpcoming)} more
                      </Button>
                    </div>
                  )}
                </div>
              )
            )}
          </section>
        ) : (
          <section aria-label="Completed sessions" className="space-y-5">
            {pastSessions.length > 0 && (
              <div className="flex flex-col md:flex-row md:items-center gap-3 md:justify-between">
                <ChoiceChips
                  label="Which completed sessions"
                  options={[
                    { value: 'all', label: 'All' },
                    {
                      value: 'needs_action',
                      label: canScheduleSession ? 'To do' : 'Unpaid',
                      count: needsActionCount,
                    },
                    { value: 'played', label: 'Played' },
                    { value: 'finalized', label: 'Finalized' },
                  ]}
                  value={historyFilter}
                  onChange={(v) => setHistoryFilter(v as HistoryFilterMode)}
                />
                {(pastSessions.length >= SEARCH_FROM || historySearch) && (
                  <StyledInput
                    containerClassName="md:w-64"
                    icon={<Search className="size-4" />}
                    placeholder="Search completed sessions"
                    aria-label="Search completed sessions"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    onClear={() => setHistorySearch('')}
                  />
                )}
              </div>
            )}

            {shownPast.length === 0 ? (
              <EmptyState
                icon={<History />}
                title={
                  pastSessions.length === 0
                    ? 'No completed sessions yet'
                    : historyFilter === 'needs_action' && !historySearch.trim()
                    ? 'All caught up'
                    : 'No sessions match'
                }
                action={
                  pastSessions.length > 0 ? (
                    <Button
                      onClick={() => {
                        setHistorySearch('');
                        setHistoryFilter('all');
                      }}
                    >
                      Show all sessions
                    </Button>
                  ) : undefined
                }
              >
                {pastSessions.length === 0
                  ? 'Once a session ends, its cost, payments and results are kept here.'
                  : historyFilter === 'needs_action' && !historySearch.trim()
                  ? canScheduleSession
                    ? 'Every split is finalized and paid.'
                    : 'You have nothing left to pay.'
                  : 'Try another filter or search word.'}
              </EmptyState>
            ) : (
              <>
                {pastByMonth.map((month) => (
                  <div key={month.key} className="space-y-3">
                    <SectionHeader title={month.label} />
                    <ul className="surface overflow-hidden divide-y divide-slate-200/70 dark:divide-white/6">
                      {month.sessions.map((session) => {
                        const club = clubOf(session);
                        return (
                          <PastSessionRow
                            key={session.id}
                            session={session}
                            club={club}
                            rsvps={rsvpsBySessionId.get(session.id) || []}
                            matches={matchesBySessionId.get(session.id) || []}
                            activePlayer={activePlayer}
                            canManage={canManageClub(club)}
                            showClubName={isAllClubsFilter}
                            estimatedShuttles={
                              session.feeSplitFinalized || session.shuttlesUsed > 0
                                ? 0
                                : estimateShuttlesFromHistory(sessions, session.clubId, session.id)
                            }
                            onOpen={() => onOpenSessionDetail(session.id)}
                            onPay={() => onOpenSessionDetail(session.id, true)}
                            onOpenMatches={() => onOpenMatchScorerForSession(session.id)}
                            onRemove={
                              canRemovePast
                                ? () => {
                                    setDeleteError(null);
                                    setPendingDelete(session);
                                  }
                                : undefined
                            }
                          />
                        );
                      })}
                    </ul>
                  </div>
                ))}
                {shownPast.length > visiblePast && (
                  <div className="flex justify-center">
                    <Button onClick={() => setVisiblePast((prev) => prev + PAGE_SIZE)}>
                      Show {Math.min(PAGE_SIZE, shownPast.length - visiblePast)} more
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </TabPanel>

      {formClub && (
        <SessionFormDialog
          open={form.open && canUseForm}
          club={formClub}
          source={form.source}
          sessions={sessions}
          activePlayer={activePlayer}
          onClose={closeForm}
          onCreateSession={onCreateSession}
          onCloneNextWeekSession={onCloneNextWeekSession}
          onPublished={(session) => {
            closeForm();
            setSection('upcoming');
            setPublished(session);
          }}
        />
      )}

      <Toast tone="success" message={notice} onDismiss={() => setNotice(null)} />

      {canRemovePast && onDeleteSession && (
        <ConfirmModal
          open={Boolean(pendingDelete)}
          title="Remove this session?"
          description={
            pendingDelete ? (
              <div className="space-y-2">
                <p>
                  <strong className="font-semibold text-slate-900 dark:text-white">{pendingDelete.title}</strong> (
                  {getSessionDateDisplay(pendingDelete.sessionDate).compactLabel}, {pendingDelete.venue}) is deleted for
                  everyone, with its answers and matches. This cannot be undone.
                </p>
                <p>Player ratings, free passes and prepaid credit it affected are rolled back.</p>
                <FormAlertBanner variant="error" message={deleteError} />
              </div>
            ) : null
          }
          confirmLabel="Remove session"
          variant="danger"
          onCancel={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
          onConfirm={async () => {
            if (!pendingDelete) return;
            setDeleteError(null);
            const result = await onDeleteSession(pendingDelete.id);
            if (result && !result.ok) {
              setDeleteError(result.reason);
              return;
            }
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
};
