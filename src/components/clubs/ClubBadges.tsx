import React from 'react';
import { Clock, Lock } from 'lucide-react';
import type { Club } from '../../types';
import { Badge } from '../ui/Badge';

export type ClubRole = 'owner' | 'member' | 'none';

/** My role in a club, and whether it is closed to walk-ins. Public is the norm, so it goes unsaid. */
export const ClubBadges: React.FC<{ club: Club; role: ClubRole; requested?: boolean }> = ({
  club,
  role,
  requested = false,
}) => (
  <>
    {role === 'owner' && <Badge tone="brand">Owner</Badge>}
    {role === 'member' && <Badge>Member</Badge>}
    {club.visibility === 'private' && (
      <Badge icon={<Lock />} title="The owner approves each player">
        Private
      </Badge>
    )}
    {requested && (
      <Badge tone="info" icon={<Clock />}>
        Requested
      </Badge>
    )}
  </>
);
