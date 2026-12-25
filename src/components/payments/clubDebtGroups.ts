import type { Club, ClubPaymentDetails, OutstandingDebtItem } from '../../types';
import { formatClubCurrency, getClubCurrencyCode, parseClubPaymentDetails } from '../../utils/badmintonLogic';

export interface ClubDebtGroup {
  club: Club;
  paymentDetails: ClubPaymentDetails;
  debts: OutstandingDebtItem[];
  unpaidDebts: OutstandingDebtItem[];
  pendingDebts: OutstandingDebtItem[];
  unpaidAmount: number;
  pendingAmount: number;
  totalAmount: number;
  isUnavailable?: boolean;
}

/**
 * Groups outstanding debts by club so a player owing money at several clubs sees each club's exact
 * amount and recipient, and settles each club separately. Unpaid clubs first, largest amount first.
 */
export function buildClubDebtGroups(
  outstandingDebts: OutstandingDebtItem[],
  clubs: Club[],
  activeClub: Club
): ClubDebtGroup[] {
  const map = new Map<string, OutstandingDebtItem[]>();
  for (let i = 0; i < outstandingDebts.length; i++) {
    const item = outstandingDebts[i];
    const cId = item.session.clubId || item.rsvp.clubId;
    const existing = map.get(cId);
    if (existing) {
      existing.push(item);
    } else {
      map.set(cId, [item]);
    }
  }

  const groups: ClubDebtGroup[] = [];
  map.forEach((items, clubId) => {
    const matchedClub =
      clubs.find((c) => c.id === clubId) || (activeClub.id === clubId ? activeClub : undefined);
    const isUnavailable = !matchedClub;
    const club: Club = matchedClub || {
      id: clubId,
      name: 'Club details unavailable',
      description: '',
      paymentInfo: items[0]?.session.paymentInfo || '',
      freeCancelHours: 0,
      lockCancelHours: 0,
      lateCancelFeePercent: 0,
      noShowFeePercent: 0,
      ownerId: '',
    };
    const paymentDetails = matchedClub
      ? matchedClub.paymentDetails ||
        parseClubPaymentDetails(matchedClub.paymentInfo, matchedClub.clubOwnerName || 'Club Owner')
      : {
          recipientName: 'Unavailable',
          phoneNumber: '',
          bankName: '',
          bankAccountNumber: '',
          paymentNotes: '',
        };
    const unpaidDebts = items.filter((d) => d.rsvp.paidStatus === 'unpaid');
    const pendingDebts = items.filter((d) => d.rsvp.paidStatus === 'pending_approval');
    const unpaidAmount = Number(unpaidDebts.reduce((sum, item) => sum + item.rsvp.feeShare, 0).toFixed(2));
    const pendingAmount = Number(pendingDebts.reduce((sum, item) => sum + item.rsvp.feeShare, 0).toFixed(2));
    const totalAmount = Number((unpaidAmount + pendingAmount).toFixed(2));
    groups.push({
      club,
      paymentDetails,
      debts: items,
      unpaidDebts,
      pendingDebts,
      unpaidAmount,
      pendingAmount,
      totalAmount,
      isUnavailable,
    });
  });

  return groups.sort((a, b) => {
    if (a.unpaidAmount > 0 && b.unpaidAmount === 0) return -1;
    if (a.unpaidAmount === 0 && b.unpaidAmount > 0) return 1;
    return b.unpaidAmount - a.unpaidAmount;
  });
}

/**
 * Debts at clubs with different currencies cannot be added into one meaningful figure, so the combined
 * amounts only carry a symbol when every club owed to uses the same currency.
 */
export function combinedDebtFormatter(groups: ClubDebtGroup[]): (amount: number) => string {
  const codes = new Set(groups.map((g) => getClubCurrencyCode(g.club)));
  const shared = codes.size === 1 ? Array.from(codes)[0] : null;
  return (amount) => (shared ? formatClubCurrency(amount, shared) : amount.toFixed(2));
}
