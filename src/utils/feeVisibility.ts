/**
 * What a member owes and has paid is between them and whoever runs that club. On a profile the
 * member sees every club they belong to; anyone else sees only the clubs they run themselves.
 */
export function getFeeVisibleClubs<T extends { id: string }>(
  memberClubs: T[],
  viewer: { isSelf: boolean; managesClub: (clubId: string) => boolean }
): T[] {
  return viewer.isSelf ? memberClubs : memberClubs.filter((club) => viewer.managesClub(club.id));
}
