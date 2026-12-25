import React from 'react';
import { Check, Link2, LogOut } from 'lucide-react';
import type { Club, Session } from '../../types';
import { formatClubCurrency, getSessionDateDisplay } from '../../utils/badmintonLogic';
import { Button, IconButton } from '../ui/Button';
import { DateBlock } from '../ui/DateBlock';
import { SegmentedControl } from '../ui/FormControls';
import { PageHeader } from '../ui/PageHeader';
import { TabPanel } from '../ui/TabPanel';
import { ClubBadges, type ClubRole } from './ClubBadges';
import { ClubMark } from './ClubMark';
import { clockLabel, findNextSession, freeCancelText, joiningText, lateCancelText, noShowText } from './clubFormat';

export type ClubPageTab = 'members' | 'settings';

interface ClubPageProps {
  club: Club;
  role: ClubRole;
  memberCount: number;
  sessions: Session[];
  tab: ClubPageTab;
  onChangeTab: (tab: ClubPageTab) => void;
  onBack: () => void;
  inviteCopied: boolean;
  onCopyInvite: () => void;
  /** Set when the viewer is a member who can leave. `dueAmount` above zero blocks it. */
  leave?: { dueAmount: number; onLeave: () => void };
  /** Member list, with anything that needs attention above it. */
  members: React.ReactNode;
  /** Present only for people who run the club. */
  settings?: React.ReactNode;
}

const Fact: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="py-2.5 flex items-baseline justify-between gap-4 text-xs">
    <dt className="text-slate-600 dark:text-slate-400 shrink-0">{label}</dt>
    <dd className="font-semibold text-slate-900 dark:text-white text-right">{value}</dd>
  </div>
);

/** One club: what it is, when it plays next, its rules, who is in it, and its settings if you run it. */
export const ClubPage: React.FC<ClubPageProps> = ({
  club,
  role,
  memberCount,
  sessions,
  tab,
  onChangeTab,
  onBack,
  inviteCopied,
  onCopyInvite,
  leave,
  members,
  settings,
}) => {
  const next = findNextSession(club, sessions);
  const nextDate = next ? getSessionDateDisplay(next.sessionDate) : null;
  const showSettings = tab === 'settings' && Boolean(settings);

  const about = (
    <section aria-label="About this club" className="surface p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-3.5">
        <ClubMark club={club} size="lg" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="text-xs text-slate-700 dark:text-slate-300 text-pretty">{club.description}</p>
          <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
            <ClubBadges club={club} role={role} />
          </div>
        </div>
      </div>
      {next && nextDate && (
        <div className="inset-panel p-3 flex items-center gap-3.5">
          <DateBlock
            weekday={nextDate.weekdayShort}
            day={nextDate.dayInt}
            month={nextDate.monthShort}
            label={nextDate.fullLabel}
            tone="brand"
          />
          <div className="min-w-0">
            <p className="text-2xs text-slate-600 dark:text-slate-400">Next session</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{next.title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
              {clockLabel(next.startTime)}, {next.venue}
            </p>
          </div>
        </div>
      )}
      {!settings && (
        <dl className="-my-2.5 divide-y divide-slate-200/70 dark:divide-white/6">
          <Fact label="Joining" value={joiningText(club)} />
          <Fact label="Free to cancel" value={freeCancelText(club)} />
          <Fact label="Late cancel fee" value={lateCancelText(club)} />
          <Fact label="No-show fee" value={noShowText(club)} />
        </dl>
      )}
    </section>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={club.name}
        subtitle={`Run by ${club.clubOwnerName || 'the club owner'}`}
        onBack={onBack}
        backLabel="Back to clubs"
        actions={
          <>
            <IconButton
              label={inviteCopied ? 'Invite link copied' : 'Copy invite link'}
              variant="tonal"
              onClick={onCopyInvite}
              className="sm:hidden"
            >
              {inviteCopied ? <Check /> : <Link2 />}
            </IconButton>
            <Button
              variant="tonal"
              icon={inviteCopied ? <Check /> : <Link2 />}
              onClick={onCopyInvite}
              className="max-sm:hidden"
            >
              {inviteCopied ? 'Link copied' : 'Copy invite link'}
            </Button>
          </>
        }
      >
        {settings && (
          <SegmentedControl<ClubPageTab>
            className="max-sm:flex max-sm:w-full"
            options={[
              { value: 'members', label: 'Members', count: memberCount },
              { value: 'settings', label: 'Settings' },
            ]}
            value={tab}
            onChange={onChangeTab}
          />
        )}
      </PageHeader>

      <TabPanel id={showSettings ? 'settings' : 'members'}>
        {showSettings ? (
          settings
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] gap-5 lg:gap-6 items-start">
            <div className="lg:col-start-2 lg:row-start-1">{about}</div>
            <div className="lg:col-start-1 lg:row-start-1 lg:row-span-2 space-y-5">{members}</div>
            {leave && (
              <div className="lg:col-start-2 lg:row-start-2 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-1">
                {leave.dueAmount > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 min-w-0 flex-1 basis-44">
                    Settle {formatClubCurrency(leave.dueAmount, club)} before you can leave.
                  </p>
                )}
                <Button
                  variant="ghost"
                  icon={<LogOut />}
                  disabled={leave.dueAmount > 0}
                  onClick={leave.onLeave}
                  className="text-rose-700! dark:text-rose-300! max-sm:w-full"
                >
                  Leave club
                </Button>
              </div>
            )}
          </div>
        )}
      </TabPanel>
    </div>
  );
};
