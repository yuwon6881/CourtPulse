import React from 'react';
import { Check, Copy, Repeat } from 'lucide-react';
import type { ActionMenuItem } from '../ui/ActionMenu';
import { Badge } from '../ui/Badge';
import type { UpcomingSession } from './upcomingSession';

/** When it is: live and imminent sessions stand out, everything else stays quiet. */
export const ProximityBadge: React.FC<{ view: UpcomingSession; onCourt?: boolean }> = ({ view, onCourt }) => {
  if (!view.proximity) return null;
  const { kind, label } = view.proximity;
  const live = kind === 'live';
  const tone = onCourt ? 'onCourt' : live || kind === 'today' ? 'brand' : kind === 'soon' ? 'warning' : 'neutral';
  return (
    <Badge tone={tone}>
      {live && (
        <span className="relative flex size-1.5" aria-hidden="true">
          <span className="absolute inset-0 rounded-full bg-current opacity-60 motion-safe:animate-ping" />
          <span className="relative size-1.5 rounded-full bg-current" />
        </span>
      )}
      {live ? 'Playing now' : label}
    </Badge>
  );
};

/** My answer for a session, or how open it is while I have not answered. */
export const MyStatusBadge: React.FC<{ view: UpcomingSession }> = ({ view }) => {
  if (view.myStatus === 'going') {
    return (
      <Badge tone="brand" icon={<Check strokeWidth={3} />}>
        Going{view.myGuests > 0 ? ` +${view.myGuests}` : ''}
      </Badge>
    );
  }
  if (view.myStatus === 'late_out') return <Badge tone="warning">Late out, {view.lateOutPercent}%</Badge>;
  if (view.spotsLeft === 0) return <Badge tone="warning">Full</Badge>;
  if (view.myStatus === 'out') return <Badge>Not going</Badge>;
  return null;
};

interface UpcomingMenuInput {
  view: UpcomingSession;
  onCopyInvite: () => void;
  onRepeat: () => void;
}

export function upcomingSessionMenu({ view, onCopyInvite, onRepeat }: UpcomingMenuInput): ActionMenuItem[] {
  const items: ActionMenuItem[] = [{ label: 'Copy invite link', icon: <Copy />, onSelect: onCopyInvite }];
  if (view.canManage) {
    items.push({
      label: 'Repeat next week',
      description: 'Same setup, seven days later',
      icon: <Repeat />,
      onSelect: onRepeat,
    });
  }
  return items;
}

