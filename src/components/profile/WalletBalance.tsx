import React from 'react';
import type { Club } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StyledSelect } from '../ui/FormControls';
import { NumberTicker } from '../ui/NumberTicker';
import { plural } from './profileFormat';
import { Stat, StatGrid } from './StatGrid';

interface WalletBalanceProps {
  club: Club;
  /** Every club to choose from, with what is worth knowing before picking it. */
  clubOptions: { id: string; label: string }[];
  onSelectClub: (clubId: string) => void;
  isSelf: boolean;
  playerFirstName: string;
  money: (amount: number) => string;
  unpaid: { amount: number; count: number };
  paid: { amount: number; count: number };
  pending: { amount: number; count: number };
  attendance: { attended: number; reliabilityRate: number; noShows: number; lateOuts: number };
  /** Ready-made text when other clubs are owed too. */
  otherClubsUnpaid: string | null;
  /** Set when the player can report the whole amount as paid. */
  payAll?: { amount: number; onPress: () => void };
}

/** What is owed in one club, and the one button that settles it. */
export const WalletBalance: React.FC<WalletBalanceProps> = ({
  club,
  clubOptions,
  onSelectClub,
  isSelf,
  playerFirstName,
  money,
  unpaid,
  paid,
  pending,
  attendance,
  otherClubsUnpaid,
  payAll,
}) => {
  const owes = unpaid.amount > 0;
  return (
    <section aria-label={`Balance in ${club.name}`} className="surface p-4 sm:p-6 space-y-6">
      {clubOptions.length > 1 ? (
        <StyledSelect
          id="profile-section-club-dropdown"
          aria-label="Club"
          value={club.id}
          onChange={(e) => onSelectClub(e.target.value)}
          containerClassName="sm:w-80"
        >
          {clubOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </StyledSelect>
      ) : (
        <h2 className="text-base font-bold text-slate-900 dark:text-white">{club.name}</h2>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isSelf ? 'You owe' : `${playerFirstName} owes`}
          </p>
          <NumberTicker
            value={unpaid.amount}
            format={money}
            className={`block font-score text-5xl leading-none mt-1.5 ${
              owes ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-white'
            }`}
          />
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
            {owes
              ? `For ${plural(unpaid.count, 'session')}`
              : pending.count > 0
              ? 'Nothing more to pay right now.'
              : paid.count > 0
              ? 'Every session here is settled.'
              : 'No bills here yet.'}
          </p>
          {otherClubsUnpaid && (
            <Badge tone="warning" className="mt-2">
              {otherClubsUnpaid}
            </Badge>
          )}
        </div>
        {payAll && (
          <Button variant="primary" size="lg" onClick={payAll.onPress} className="w-full sm:w-auto">
            I’ve paid {money(payAll.amount)}
          </Button>
        )}
      </div>

      <StatGrid label={`Payments and attendance in ${club.name}`} className="sm:grid-cols-4">
        <Stat
          label="Paid so far"
          value={money(paid.amount)}
          detail={`${plural(paid.count, 'session')} settled`}
        />
        <Stat
          label="Being checked"
          value={money(pending.amount)}
          tone={pending.count > 0 ? 'waiting' : 'default'}
          detail={pending.count > 0 ? `${plural(pending.count, 'payment')} with the host` : 'Nothing waiting'}
        />
        <Stat
          label="Sessions played"
          value={attendance.attended}
          detail="In this club"
        />
        <Stat
          label="Showed up"
          value={
            attendance.attended + attendance.noShows + attendance.lateOuts > 0
              ? `${attendance.reliabilityRate}%`
              : '–'
          }
          detail={
            attendance.noShows > 0
              ? plural(attendance.noShows, 'no-show')
              : attendance.lateOuts > 0
              ? plural(attendance.lateOuts, 'late cancel')
              : attendance.attended > 0
              ? 'Never missed one'
              : 'No sessions yet'
          }
        />
      </StatGrid>

      <p className="text-xs text-slate-600 dark:text-slate-400 pt-4 border-t border-slate-200/70 dark:border-white/6 text-pretty">
        Run by {club.clubOwnerName || 'the club owner'}. Cancelling is free until {club.freeCancelHours} hours before a
        session. After that it costs {club.lateCancelFeePercent}% of the share, and a no-show costs{' '}
        {club.noShowFeePercent}%.
      </p>
    </section>
  );
};
