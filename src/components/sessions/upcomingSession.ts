import type { Club, Player, Session, SessionRsvp } from '../../types';
import {
  checkSessionFeeInputs,
  evaluateJoinWindow,
  evaluateTapOutWindow,
  getRsvpGuestCount,
  getSessionDateDisplay,
  getSessionGoingHeadcount,
} from '../../utils/badmintonLogic';
import { getTimeZoneShortLabel, resolveClubTimeZone } from '../../utils/clubTime';
import { countCourts, normalizeExtendableToCourts } from '../../utils/courtAdvice';
import { buildSessionCostDraft } from '../../utils/sessionFlowHelpers';
import { getSessionProximityBadge } from '../../utils/sessionQoLHelpers';

export type MySessionStatus = 'going' | 'late_out' | 'out' | 'none';

interface DescribeInput {
  session: Session;
  club: Club;
  rsvps: SessionRsvp[];
  activePlayer: Player | null;
  nowMs: number;
  canManage: boolean;
  /** Shuttles the club usually gets through, until this session has its own count. */
  usualShuttles: number;
  /** False when the viewer has no way to answer (no linked player, or a read-only list). */
  canAnswer: boolean;
}

/** Everything the hero and the list cards say about one upcoming session, worked out once. */
export function describeUpcomingSession({
  session,
  club,
  rsvps,
  activePlayer,
  nowMs,
  canManage,
  usualShuttles,
  canAnswer,
}: DescribeInput) {
  const zone = resolveClubTimeZone(club.timezone);
  const headcount = getSessionGoingHeadcount(rsvps);
  const mine = activePlayer ? rsvps.find((r) => r.playerId === activePlayer.id) : undefined;
  const myStatus: MySessionStatus =
    mine?.status === 'going' || mine?.status === 'late_out' || mine?.status === 'out' ? mine.status : 'none';
  const spotsLeft = Math.max(0, session.maxPlayers - headcount);
  const policy = evaluateTapOutWindow(session, club, nowMs, zone);
  const joinWindow = evaluateJoinWindow(session, nowMs, zone);
  const booked = session.bookingStatus === 'booked';
  const extendTo = normalizeExtendableToCourts(session.extendableToCourts);
  const cost = buildSessionCostDraft(session, usualShuttles);
  const total = checkSessionFeeInputs(cost.courtFee, cost.shuttlesUsed, cost.shuttleUnitCost);
  const canExtend = booked && !session.feeSplitFinalized && extendTo > (countCourts(session.courtNumbers) ?? 1);

  return {
    session,
    club,
    date: getSessionDateDisplay(session.sessionDate),
    zoneLabel: getTimeZoneShortLabel(zone, nowMs),
    proximity: getSessionProximityBadge(session, nowMs, zone),
    people: rsvps
      .filter((r) => r.status === 'going')
      .map((r) => {
        const guests = getRsvpGuestCount(r);
        return { id: r.playerId, name: guests > 0 ? `${r.playerName} (+${guests})` : r.playerName };
      }),
    headcount,
    spotsLeft,
    myStatus,
    myGuests: getRsvpGuestCount(mine),
    lateOutPercent: mine?.penaltyPercentApplied ?? 0,
    policy,
    booked,
    place: booked && session.courtNumbers ? `${session.venue}, ${session.courtNumbers}` : session.venue,
    extendTo: canExtend ? extendTo : 0,
    /** Court and shuttles split between everyone in so far, or across a full roster while it is empty. */
    estimatedShare:
      session.courtFee > 0
        ? (total.courtFee + total.shuttleFee) / Math.max(1, headcount || session.maxPlayers)
        : null,
    paysBefore: session.paymentTiming === 'before' && !session.feeSplitFinalized,
    canManage,
    canJoin:
      canAnswer &&
      Boolean(activePlayer) &&
      myStatus !== 'going' &&
      spotsLeft > 0 &&
      (canManage || (joinWindow.canJoin && myStatus !== 'late_out')),
  };
}

export type UpcomingSession = ReturnType<typeof describeUpcomingSession>;

/** The game to lead with: the next one I am in, else the next I could join, else the next one. */
export function pickNextGame(list: UpcomingSession[]): UpcomingSession | null {
  return list.find((s) => s.myStatus === 'going') ?? list.find((s) => s.canJoin) ?? list[0] ?? null;
}
