import React, { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { describeAuthError, refreshCurrentUser, resendVerificationEmail } from '../../firebase';
import { Button } from '../ui/Button';
import { FormAlertBanner } from '../ui/FormControls';
import { AuthHeading, AuthLayout, BrandPanel } from './AuthLayout';

interface VerifyEmailScreenProps {
  email: string;
  onVerified: () => void;
  onSignOut: () => void;
}

export const VerifyEmailScreen: React.FC<VerifyEmailScreenProps> = ({ email, onVerified, onSignOut }) => {
  const [pending, setPending] = useState<'check' | 'resend' | null>(null);
  const [message, setMessage] = useState<{ text: string; variant: 'success' | 'warning' } | null>(null);
  const busy = pending !== null;

  const warn = (text: string | null) => setMessage(text ? { text, variant: 'warning' } : null);

  const handleCheck = async () => {
    setPending('check');
    setMessage(null);
    try {
      const refreshed = await refreshCurrentUser();
      if (refreshed?.emailVerified) {
        onVerified();
      } else {
        warn('Not verified yet. Open the link in the email, then try again.');
      }
    } catch (err) {
      warn(describeAuthError(err));
    } finally {
      setPending(null);
    }
  };

  const handleResend = async () => {
    setPending('resend');
    setMessage(null);
    try {
      await resendVerificationEmail();
      setMessage({ text: 'Sent again. It can take a minute to arrive.', variant: 'success' });
    } catch (err) {
      warn(describeAuthError(err));
    } finally {
      setPending(null);
    }
  };

  return (
    <AuthLayout animateCourt={false} panel={<BrandPanel />}>
      <div className="space-y-6">
        <span className="size-12 rounded-2xl bg-emerald-100/80 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <AuthHeading title="Check your email">
          We sent a link to <span className="font-semibold text-slate-900 dark:text-white">{email}</span>. Open it,
          then come back here.
        </AuthHeading>
        <FormAlertBanner
          message={message?.text}
          variant={message?.variant}
          onDismiss={() => setMessage(null)}
        />
        <div className="space-y-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            loading={pending === 'check'}
            disabled={busy}
            onClick={handleCheck}
          >
            I&apos;ve opened the link
          </Button>
          <Button size="lg" fullWidth loading={pending === 'resend'} disabled={busy} onClick={handleResend}>
            Send the email again
          </Button>
          <Button variant="ghost" size="lg" fullWidth onClick={onSignOut}>
            Use a different account
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
};
