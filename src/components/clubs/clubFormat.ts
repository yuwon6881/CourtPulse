import type { Club, ClubPaymentDetails, Session } from '../../types';
import {
  CLUB_CURRENCY_OPTIONS,
  getClubCurrencyCode,
  getClubCurrencySymbol,
  getSessionDateDisplay,
  getSessionStartTimestampMs,
  isSessionCompletedOrPast,
  parseClubPaymentDetails,
  parseSessionTimeMinutes,
} from '../../utils/badmintonLogic';
import { resolveClubTimeZone } from '../../utils/clubTime';

/** Plain-language wording for club facts, shared by the club page, its settings and the cards. */

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "8 pm", "7:30 pm"; an unreadable time is shown as the host typed it. */
export function clockLabel(time: string): string {
  const parsed = parseSessionTimeMinutes(time);
  if (!parsed) return time;
  const hour = parsed.hours % 12 || 12;
  const minutes = parsed.minutes ? `:${String(parsed.minutes).padStart(2, '0')}` : '';
  return `${hour}${minutes} ${parsed.hours < 12 ? 'am' : 'pm'}`;
}

/** The club's next session that has not finished yet, by club time. */
export function findNextSession(club: Club, sessions: Session[]): Session | null {
  const zone = resolveClubTimeZone(club.timezone);
  const now = Date.now();
  let best: { session: Session; startMs: number } | null = null;
  for (const session of sessions) {
    if (session.clubId !== club.id || isSessionCompletedOrPast(session, now, zone)) continue;
    const startMs = getSessionStartTimestampMs(session, zone);
    if (startMs === null) continue;
    if (!best || startMs < best.startMs) best = { session, startMs };
  }
  return best?.session ?? null;
}

export function shortSessionDate(session: Session): string {
  return getSessionDateDisplay(session.sessionDate).compactLabel;
}

function percentOfShare(percent: number): string {
  if (percent <= 0) return 'No fee';
  if (percent === 100) return 'The full share';
  return `${percent}% of the share`;
}

export function freeCancelText(club: Pick<Club, 'freeCancelHours'>): string {
  if (club.freeCancelHours <= 0) return 'Right up to the start';
  return `Until ${plural(club.freeCancelHours, 'hour')} before`;
}

export function lateCancelText(club: Pick<Club, 'lateCancelFeePercent'>): string {
  return percentOfShare(club.lateCancelFeePercent);
}

export function noShowText(club: Pick<Club, 'noShowFeePercent'>): string {
  return percentOfShare(club.noShowFeePercent);
}

export function joiningText(club: Pick<Club, 'visibility'>): string {
  return club.visibility === 'private' ? 'The owner approves each player' : 'Anyone, straight away';
}

/** "US Dollar ($)" from the option label "USD ($) — US Dollar". */
export function currencyText(club: Pick<Club, 'currency'>): string {
  const code = getClubCurrencyCode(club);
  const option = CLUB_CURRENCY_OPTIONS.find((o) => o.code === code);
  const name = option?.label.split('—')[1]?.trim() || code;
  return `${name} (${getClubCurrencySymbol(club)})`;
}

/** "Asia/Kuala_Lumpur" reads as "Kuala Lumpur time". */
export function timeZoneText(zone: string): string {
  const city = zone.split('/').pop()?.replace(/_/g, ' ') || zone;
  return `${city} time`;
}

export function clubPayment(club: Club): ClubPaymentDetails {
  return club.paymentDetails || parseClubPaymentDetails(club.paymentInfo, club.clubOwnerName || 'Club owner');
}
