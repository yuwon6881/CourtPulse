import React, { useState } from 'react';
import { Hourglass } from 'lucide-react';
import type { Player } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { FormAlertBanner, SegmentedControl, StyledInput } from '../ui/FormControls';
import { AuthHeading, AuthLayout, BrandPanel } from './AuthLayout';

interface ProfileSetupScreenProps {
  accountName: string;
  accountEmail: string;
  unclaimedPlayers: Player[];
  pendingClaimPlayer: Player | null;
  /** A claim document exists even if its profile is not in the loaded list (so Cancel stays reachable). */
  hasPendingClaim?: boolean;
  onCreateProfile: (name: string) => Promise<void>;
  onRequestClaim: (playerId: string) => Promise<void>;
  onCancelClaim: () => Promise<void>;
  onSignOut: () => void;
}

/**
 * First sign-in: the account is not linked to a player yet. The player either starts a new
 * profile or asks an admin to link an existing one (e.g. a profile created before accounts).
 */
export const ProfileSetupScreen: React.FC<ProfileSetupScreenProps> = ({
  accountName,
  accountEmail,
  unclaimedPlayers,
  pendingClaimPlayer,
  hasPendingClaim = false,
  onCreateProfile,
  onRequestClaim,
  onCancelClaim,
  onSignOut,
}) => {
  const [mode, setMode] = useState<'new' | 'claim'>('new');
  const [name, setName] = useState(accountName);
  const [nameError, setNameError] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  /** `new`, `cancel`, or the id of the profile being claimed. */
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;

  const run = async (key: string, action: () => Promise<void>) => {
    setPending(key);
    setSubmitError(null);
    try {
      await action();
    } catch (err) {
      // Write helpers already throw a friendly sentence; never show raw JSON or SDK internals.
      const raw = err instanceof Error ? err.message.trim() : '';
      setSubmitError(
        raw && !raw.startsWith('{') && raw.length <= 200
          ? raw
          : 'Your profile could not be set up. Check your connection and try again.'
      );
    } finally {
      setPending(null);
    }
  };

  const signOut = (
    <Button variant="ghost" size="lg" fullWidth onClick={onSignOut}>
      Sign out
    </Button>
  );
  const errorBanner = (
    <FormAlertBanner message={submitError} variant="error" onDismiss={() => setSubmitError(null)} />
  );

  if (pendingClaimPlayer || hasPendingClaim) {
    return (
      <AuthLayout animateCourt={false} panel={<BrandPanel />}>
        <div className="space-y-6">
          {pendingClaimPlayer ? (
            <Avatar name={pendingClaimPlayer.name} seed={pendingClaimPlayer.id} size="lg" />
          ) : (
            <span className="size-12 rounded-2xl bg-blue-100/80 dark:bg-blue-400/12 text-blue-700 dark:text-blue-300 flex items-center justify-center">
              <Hourglass className="size-6" aria-hidden="true" />
            </span>
          )}
          <AuthHeading title="Waiting for approval">
            {pendingClaimPlayer ? (
              <>
                You asked to use the profile{' '}
                <span className="font-semibold text-slate-900 dark:text-white">{pendingClaimPlayer.name}</span> with{' '}
                {accountEmail}. A site admin will check it&apos;s you, then this page opens your clubs.
              </>
            ) : (
              `You asked to link ${accountEmail} to an existing profile. A site admin needs to approve it, or you can cancel and start again.`
            )}
          </AuthHeading>
          {errorBanner}
          <div className="space-y-2">
            <Button
              size="lg"
              fullWidth
              loading={pending === 'cancel'}
              disabled={busy}
              onClick={() => void run('cancel', onCancelClaim)}
            >
              Cancel request
            </Button>
            {signOut}
          </div>
        </div>
      </AuthLayout>
    );
  }

  const q = search.trim().toLowerCase();
  const matches = q
    ? unclaimedPlayers
        .filter((p) => p.name.toLowerCase().includes(q) || p.playerTag.toLowerCase().includes(q))
        .slice(0, 10)
    : unclaimedPlayers.slice(0, 10);

  return (
    <AuthLayout animateCourt={false} panel={<BrandPanel />}>
      <div className="space-y-6">
        <AuthHeading title="Set up your player profile">Signed in as {accountEmail}</AuthHeading>
        <SegmentedControl
          fullWidth
          options={[
            { value: 'new', label: 'New profile' },
            { value: 'claim', label: 'I already have one' },
          ]}
          value={mode}
          onChange={(val) => {
            setMode(val);
            setNameError('');
            setSubmitError(null);
          }}
        />

        {errorBanner}

        {mode === 'new' ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = name.trim();
              if (!trimmed) {
                setNameError('Enter the name other players know you by.');
                return;
              }
              if (trimmed.length < 2) {
                setNameError('Your name needs at least 2 characters.');
                return;
              }
              void run('new', () => onCreateProfile(trimmed));
            }}
            className="space-y-4"
          >
            <StyledInput
              id="profile-setup-name"
              label="Player name"
              type="text"
              maxLength={80}
              value={name}
              error={nameError}
              helperText="This is how you appear in sessions and standings."
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError('');
              }}
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={pending === 'new'}
              disabled={busy}
            >
              Create my profile
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400 text-pretty">
              Find the profile your club made for you. A site admin confirms it&apos;s you before linking it to this
              account.
            </p>
            <StyledInput
              id="profile-claim-search"
              label="Search by name or tag"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Kevin or kevin#204"
            />
            {matches.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400 py-4 text-center text-pretty">
                {q
                  ? 'No profile matches that. Check the spelling, or create a new one.'
                  : 'There are no profiles waiting to be claimed. Create a new one instead.'}
              </p>
            ) : (
              <ul className="surface px-4 divide-y divide-slate-200/70 dark:divide-white/6 max-h-80 overflow-y-auto overscroll-contain">
                {matches.map((p) => (
                  <li key={p.id} className="py-3 flex items-center gap-3">
                    <Avatar name={p.name} seed={p.id} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{p.playerTag}</p>
                    </div>
                    <Button
                      variant="tonal"
                      size="sm"
                      loading={pending === p.id}
                      disabled={busy}
                      onClick={() => void run(p.id, () => onRequestClaim(p.id))}
                    >
                      This is me
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {signOut}
      </div>
    </AuthLayout>
  );
};
