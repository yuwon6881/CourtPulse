export interface ClubDataWait {
  /** Signed in with a real account; the local demo has its data at once. */
  signedIn: boolean;
  /** The server has answered for this account's sessions and sign-ups. Turns false again after joining or leaving. */
  dataLoaded: boolean;
  /** The above has been true at least once since signing in. */
  seenBefore: boolean;
  sessionCount: number;
  /** The server has answered for the clubs themselves. */
  clubsLoaded: boolean;
  clubCount: number;
}

/**
 * Whether a club view should show its loading shapes. Only while there is nothing true to show: an empty
 * list would claim "no sessions", but a refresh after joining a club must not replace what is on screen.
 */
export function isWaitingForClubData(state: ClubDataWait): boolean {
  if (!state.signedIn) return false;
  if (!state.clubsLoaded && state.clubCount === 0) return true;
  return !state.dataLoaded && (!state.seenBefore || state.sessionCount === 0);
}
