import React from 'react';
import { Moon, Sun } from 'lucide-react';
import type { Club, OutstandingDebtItem, PermissionTier, Player, PlayerBenefitWallet } from '../types';
import { useTheme, type ThemeMode } from '../utils/theme';
import { AccountSection } from './settings/AccountSection';
import { ClubsSection } from './settings/ClubsSection';
import { ProfileSection } from './settings/ProfileSection';
import { SettingsRow, SettingsSection } from './settings/SettingsSection';
import { SegmentedControl } from './ui/FormControls';
import { PageHeader } from './ui/PageHeader';

interface SettingsViewProps {
  activePlayer: Player;
  activeClub: Club;
  joinedClubs: Club[];
  activePlayerDebts?: OutstandingDebtItem[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
  permissionTier: PermissionTier;
  onUpdateOwnProfile: (updates: { name: string }) => Promise<void>;
  onLeaveClub?: (clubId: string) => Promise<void>;
  onDeleteOwnAccount?: (options?: { password?: string }) => Promise<void>;
  /** How the account proves it is really the owner before deletion. */
  reauthMethod?: 'password' | 'google' | 'unknown';
  onOpenClubsView?: () => void;
}

const ROLE_LABELS: Record<PermissionTier, string> = {
  admin: 'Site admin',
  club_owner: 'Club owner',
  user: 'Member',
};

const THEME_OPTIONS: { value: ThemeMode; label: React.ReactNode }[] = [
  {
    value: 'light',
    label: (
      <span className="inline-flex items-center gap-1.5">
        <Sun className="size-4" />
        Light
      </span>
    ),
  },
  {
    value: 'dark',
    label: (
      <span className="inline-flex items-center gap-1.5">
        <Moon className="size-4" />
        Dark
      </span>
    ),
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  activePlayer,
  activeClub,
  joinedClubs,
  activePlayerDebts = [],
  walletsMap,
  permissionTier,
  onUpdateOwnProfile,
  onLeaveClub,
  onDeleteOwnAccount,
  reauthMethod = 'unknown',
  onOpenClubsView,
}) => {
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-8 max-w-4xl">
      <PageHeader title="Settings" />

      <ProfileSection
        player={activePlayer}
        roleLabel={ROLE_LABELS[permissionTier]}
        onUpdateOwnProfile={onUpdateOwnProfile}
      />

      <SettingsSection title="Appearance" description="Saved on this device.">
        <SettingsRow label="Theme">
          <SegmentedControl<ThemeMode> options={THEME_OPTIONS} value={theme} onChange={setTheme} />
        </SettingsRow>
      </SettingsSection>

      <ClubsSection
        player={activePlayer}
        clubs={joinedClubs}
        activeClubId={activeClub?.id ?? null}
        debts={activePlayerDebts}
        walletsMap={walletsMap}
        onLeaveClub={onLeaveClub}
        onOpenClubsView={onOpenClubsView}
      />

      <AccountSection
        player={activePlayer}
        reauthMethod={reauthMethod}
        onDeleteOwnAccount={onDeleteOwnAccount}
      />
    </div>
  );
};
