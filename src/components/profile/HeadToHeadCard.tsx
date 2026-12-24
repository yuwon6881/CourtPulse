import React from 'react';
import { Avatar } from '../ui/Avatar';

export interface DirectRecord {
  togetherWins: number;
  togetherLosses: number;
  /** Their wins and losses against the viewer. */
  vsWins: number;
  vsLosses: number;
  singlesVsWins: number;
  singlesVsLosses: number;
  doublesVsWins: number;
  doublesVsLosses: number;
}

interface HeadToHeadCardProps {
  viewer: { id: string; name: string };
  other: { id: string; name: string };
  record: DirectRecord;
}

const Face: React.FC<{ person: { id: string; name: string }; label: string }> = ({ person, label }) => (
  <span className="flex flex-col items-center gap-1.5 w-20 min-w-0">
    <Avatar name={person.name} seed={person.id} size="lg" />
    <span className="max-w-full text-xs font-semibold text-slate-900 dark:text-white truncate">{label}</span>
  </span>
);

/** You against them, as a scoreboard, plus how you do on the same side of the net. */
export const HeadToHeadCard: React.FC<HeadToHeadCardProps> = ({ viewer, other, record }) => {
  const firstName = other.name.split(' ')[0];
  const against = record.vsWins + record.vsLosses;
  const together = record.togetherWins + record.togetherLosses;
  const formats = [
    record.singlesVsWins + record.singlesVsLosses > 0 &&
      `Singles ${record.singlesVsLosses}–${record.singlesVsWins}`,
    record.doublesVsWins + record.doublesVsLosses > 0 &&
      `Doubles ${record.doublesVsLosses}–${record.doublesVsWins}`,
  ].filter(Boolean);

  return (
    <section aria-label={`You and ${other.name}`} className="surface p-4 sm:p-5">
      {against + together === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          You and {firstName} haven’t shared a court yet.
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-10">
          <div className="flex items-start justify-center gap-4">
            <Face person={viewer} label="You" />
            <div className="text-center pt-2 min-w-24">
              <p className="font-score text-4xl leading-10 text-slate-900 dark:text-white">
                <span className="sr-only">
                  You won {record.vsLosses}, {firstName} won {record.vsWins}
                </span>
                <span aria-hidden="true">
                  {record.vsLosses} – {record.vsWins}
                </span>
              </p>
              <p className="text-2xs text-slate-500 dark:text-slate-400">
                {against === 0 ? 'Never played each other' : formats.join(', ')}
              </p>
            </div>
            <Face person={other} label={firstName} />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 text-center sm:text-left text-balance">
            {together === 0 ? (
              `You haven’t partnered ${firstName} in doubles yet.`
            ) : (
              <>
                As doubles partners you’ve{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  won {record.togetherWins} and lost {record.togetherLosses}
                </strong>
                .
              </>
            )}
          </p>
        </div>
      )}
    </section>
  );
};
