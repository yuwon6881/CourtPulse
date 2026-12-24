import React, { useState } from 'react';
import type { Player } from '../../types';
import { Button } from '../ui/Button';
import { ConfirmModal, FormAlertBanner } from '../ui/FormControls';
import { PasswordField } from '../auth/PasswordField';
import { SettingsRow, SettingsSection } from './SettingsSection';

interface AccountSectionProps {
  player: Player;
  /** How the account proves it is really the owner before deletion. */
  reauthMethod: 'password' | 'google' | 'unknown';
  onDeleteOwnAccount?: (options?: { password?: string }) => Promise<void>;
}

export const AccountSection: React.FC<AccountSectionProps> = ({ player, reauthMethod, onDeleteOwnAccount }) => {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (reauthMethod === 'unknown' && !onDeleteOwnAccount) return null;

  return (
    <SettingsSection title="Account">
      {reauthMethod !== 'unknown' && (
        <SettingsRow label="You sign in with">{reauthMethod === 'google' ? 'Google' : 'Email and password'}</SettingsRow>
      )}
      {onDeleteOwnAccount && (
        <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm text-slate-600 dark:text-slate-400">Delete account</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 text-pretty">
              Removes your profile, upcoming sessions and gear for good.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Delete my account"
            className="text-rose-700! dark:text-rose-300! hover:bg-rose-50! dark:hover:bg-rose-400/10! -mr-2"
            onClick={() => {
              setError(null);
              setPassword('');
              setConfirming(true);
            }}
          >
            Delete
          </Button>
        </div>
      )}

      {onDeleteOwnAccount && (
        <ConfirmModal
          open={confirming}
          title="Delete your account?"
          description={
            <div className="space-y-3">
              <p>
                This permanently deletes{' '}
                <strong className="font-semibold">
                  {player.name} ({player.playerTag})
                </strong>
                : your profile, club memberships, upcoming sessions, join requests, gear and sign-in. It cannot be
                undone.
              </p>
              <p>
                Pay any session fees first. If you own a club, a site admin has to transfer or delete it before you
                can go.
              </p>
              <p>
                Past session records and any club credit stay with the club. Ask the club owner if you want your
                credit cleared.
              </p>
              {reauthMethod === 'password' && (
                <PasswordField
                  id="delete-account-password"
                  label="Your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  helperText="We ask so nobody else can do this."
                />
              )}
              {reauthMethod === 'google' && <p>Google will ask you to confirm in a pop-up.</p>}
              <FormAlertBanner variant="error" message={error} />
            </div>
          }
          confirmLabel="Delete my account"
          cancelLabel="Keep account"
          variant="danger"
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            if (reauthMethod === 'password' && !password) {
              setError('Enter your password to continue.');
              return;
            }
            setError(null);
            try {
              await onDeleteOwnAccount(reauthMethod === 'password' ? { password } : undefined);
              setPassword('');
              setConfirming(false);
            } catch (err) {
              // Keep the dialog open so a wrong password can be corrected right away.
              setError(
                err instanceof Error && err.message ? err.message : 'Your account was not deleted. Try again.'
              );
            }
          }}
        />
      )}
    </SettingsSection>
  );
};
