import type { Club, Player } from '../../types';

/** A person in the site directory, with the clubs they play in and the one they may own. */
export interface DirectoryPerson {
  player: Player;
  joinedIds: string[];
  joinedClubs: Club[];
  ownedClub: Club | null;
}

export interface DirectoryFilters {
  role: 'all' | 'owners' | 'members';
  clubId: string;
  sort: 'name_asc' | 'rating_desc' | 'games_desc' | 'clubs_desc';
}

export interface LedgerFilters {
  show: 'all' | 'owing' | 'perks';
  sort: 'due_desc' | 'pending_desc' | 'received_desc' | 'rating_desc' | 'name_asc';
}

export const DEFAULT_DIRECTORY_FILTERS: DirectoryFilters = { role: 'all', clubId: 'all', sort: 'name_asc' };
export const DEFAULT_LEDGER_FILTERS: LedgerFilters = { show: 'all', sort: 'due_desc' };

/** Rows shown before "Show more". */
export const PAGE_SIZE = 30;
