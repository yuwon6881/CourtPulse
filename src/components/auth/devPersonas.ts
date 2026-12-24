import type { PermissionTier } from '../../types';

export interface DevLoginPersona {
  id: string;
  playerId: string;
  name: string;
  email: string;
  roleLabel: string;
  tier: PermissionTier;
}

export const DEV_LOGIN_PERSONAS: DevLoginPersona[] = [
  {
    id: 'dev_admin',
    playerId: 'player_alex',
    name: 'Alex Tan',
    email: 'alex.tan@dev.courtpulse.local',
    roleLabel: 'Site Admin · Owns Bintang Prime Club',
    tier: 'admin',
  },
  {
    id: 'dev_owner',
    playerId: 'player_chloe',
    name: 'Chloe Lim',
    email: 'chloe.lim@dev.courtpulse.local',
    roleLabel: 'Club Owner · Owns Metro Weekend Smashers',
    tier: 'club_owner',
  },
  {
    id: 'dev_member',
    playerId: 'player_kevin',
    name: 'Kevin Lee',
    email: 'kevin.lee@dev.courtpulse.local',
    roleLabel: 'Club Member · Joined Bintang Prime Club',
    tier: 'user',
  },
];
