import type { BadmintonMatch } from '../../types';
import {
  formatMatchSideLabel,
  getMatchSidePlayers,
  getPlayerSideInMatch,
  getSessionDateDisplay,
} from '../../utils/badmintonLogic';

/** 1 -> "1st", 22 -> "22nd". */
export function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Points with an explicit sign, so a gain never reads like a plain count. */
export function signed(n: number, digits = 0): string {
  const text = Math.abs(n).toFixed(digits);
  if (Number(text) === 0) return text;
  return n > 0 ? `+${text}` : `−${text}`;
}

/** "Thu 15 Oct" for a session's calendar date. */
export function sessionDayLabel(dateIso: string): string {
  const d = getSessionDateDisplay(dateIso);
  return d.dayInt > 0 ? `${d.weekdayShort} ${d.dayInt} ${d.monthShort}` : d.compactLabel;
}

/** "Kevin Lee" -> "Kevin L.", for two names on one phone-width line. */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return name;
  return `${words[0]} ${Array.from(words[words.length - 1])[0]}.`;
}

export interface MatchPerson {
  id: string;
  name: string;
}

export interface MatchFromPlayerSide {
  won: boolean;
  myScore: number;
  theirScore: number;
  mine: MatchPerson[];
  theirs: MatchPerson[];
}

/** A match told from one player's side: their team first, their score first. */
export function matchFromPlayerSide(match: BadmintonMatch, playerId: string): MatchFromPlayerSide {
  const inA = getPlayerSideInMatch(match, playerId) === 'A';
  const people = (side: 'A' | 'B'): MatchPerson[] => {
    const list = getMatchSidePlayers(match, side);
    return list.length > 0 ? list : [{ id: `${match.id}-${side}`, name: formatMatchSideLabel(match, side) }];
  };
  return {
    won: match.winnerSide === (inA ? 'A' : 'B'),
    myScore: inA ? match.scoreTeamA : match.scoreTeamB,
    theirScore: inA ? match.scoreTeamB : match.scoreTeamA,
    mine: people(inA ? 'A' : 'B'),
    theirs: people(inA ? 'B' : 'A'),
  };
}
