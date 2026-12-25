import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Club, Session } from '../../types';
import { getSessionDateDisplay } from '../../utils/badmintonLogic';
import {
  describeAuthError,
  registerWithEmailPassword,
  sendPasswordReset,
  signInWithEmailPassword,
} from '../../firebase';
import { Button } from '../ui/Button';
import { FormAlertBanner, SegmentedControl, StyledInput } from '../ui/FormControls';
import { collapse } from '../ui/motion';
import { AuthHeading, AuthLayout, BrandPanel } from './AuthLayout';
import { DevQuickAccess } from './DevQuickAccess';
import type { DevLoginPersona } from './devPersonas';
import { GoogleMark } from './GoogleMark';
import { PasswordField } from './PasswordField';
import { SessionPanel } from './SessionPanel';

interface AuthGateScreenProps {
  invitedClub: Club | null;
  invitedSession?: Session | null;
  initialMode?: 'login' | 'register';
  onBackToSessionPreview?: () => void;
  onSignInWithGoogle: () => Promise<void>;
  onDevLogin?: (persona: DevLoginPersona) => void;
  authError: string | null;
  /** One-off success message carried over a sign-out (e.g. "account deleted"). */
  signedOutNotice?: string | null;
}

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type PendingAction = 'google' | 'email' | 'reset';

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  invitedClub,
  invitedSession,
  initialMode = 'login',
  onBackToSessionPreview,
  onSignInWithGoogle,
  onDevLogin,
  authError,
  signedOutNotice = null,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const busy = pending !== null;
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(signedOutNotice);

  const isDevEnvironment = Boolean(import.meta.env.DEV);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // The notice may arrive just after this screen mounts (set while signing out).
  useEffect(() => {
    if (signedOutNotice) setNotice(signedOutNotice);
  }, [signedOutNotice]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const clearFieldErrors = () => {
    setNameError('');
    setEmailError('');
    setPasswordError('');
  };

  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (releaseTimerRef.current !== null) clearTimeout(releaseTimerRef.current);
    },
    []
  );

  // After a successful sign-in or registration the app still has to refresh the login token
  // before it swaps this screen out. Staying busy through that gap stops the form from looking
  // idle (and inviting repeat clicks); the timer is only a safety net if the swap never comes.
  const run = async (
    kind: PendingAction,
    action: () => Promise<unknown>,
    options: { staysBusyOnSuccess?: boolean } = {}
  ) => {
    if (releaseTimerRef.current !== null) {
      clearTimeout(releaseTimerRef.current);
      releaseTimerRef.current = null;
    }
    setPending(kind);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (options.staysBusyOnSuccess) {
        releaseTimerRef.current = setTimeout(() => {
          releaseTimerRef.current = null;
          setPending(null);
        }, 10000);
        return;
      }
    } catch (err) {
      const msg = describeAuthError(err);
      if (msg) setError(msg);
    }
    setPending(null);
  };

  const validateEmailField = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return 'Enter your email address.';
    if (!EMAIL_REGEX.test(trimmed)) {
      return 'Enter a valid email address, like you@example.com.';
    }
    return '';
  };

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const eErr = validateEmailField(email);
    const pErr = !password ? 'Enter your password.' : '';
    setEmailError(eErr);
    setPasswordError(pErr);
    if (eErr || pErr) return;

    void run('email', () => signInWithEmailPassword(email, password), {
      staysBusyOnSuccess: true,
    });
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedName = regName.trim();
    const nErr = !trimmedName
      ? 'Enter your full name.'
      : trimmedName.length < 2
      ? 'Your name needs at least 2 characters.'
      : '';
    const eErr = validateEmailField(email);
    const pErr = !password
      ? 'Create a password.'
      : password.length < MIN_PASSWORD_LENGTH
      ? `Use at least ${MIN_PASSWORD_LENGTH} characters.`
      : '';

    setNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);
    if (nErr || eErr || pErr) return;

    void run('email', () => registerWithEmailPassword(regName, email, password), {
      staysBusyOnSuccess: true,
    });
  };

  const handleForgotPassword = () => {
    setError(null);
    setNotice(null);
    const eErr = validateEmailField(email);
    if (eErr) {
      setEmailError('Enter your email here first, then tap “Forgot password?” again.');
      return;
    }
    void run('reset', async () => {
      await sendPasswordReset(email);
      setNotice(`If an account exists for ${email.trim()}, a reset link is on its way.`);
    });
  };

  const isLogin = mode === 'login';

  return (
    <AuthLayout
      animateCourt={!invitedSession}
      panel={
        invitedSession ? (
          <SessionPanel session={invitedSession} club={invitedClub} size="summary" />
        ) : (
          <BrandPanel />
        )
      }
    >
      <div className="space-y-6">
        <div>
          {onBackToSessionPreview && (
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowLeft />}
              onClick={onBackToSessionPreview}
              className="-ml-3 mb-2"
            >
              Session details
            </Button>
          )}
          <AuthHeading
            title={
              invitedSession ? 'Claim your spot' : invitedClub ? `Join ${invitedClub.name}` : 'Get on court'
            }
          >
            {invitedSession
              ? `Sign in or create an account to join on ${getSessionDateDisplay(invitedSession.sessionDate).compactLabel}.`
              : invitedClub
              ? 'Sign in or create an account to accept your invitation.'
              : 'Sign in to see your club’s sessions, or create an account to join one.'}
          </AuthHeading>
        </div>

        <SegmentedControl
          fullWidth
          options={[
            { value: 'login', label: 'Sign in' },
            { value: 'register', label: 'Create account' },
          ]}
          value={mode}
          onChange={(val) => {
            setMode(val);
            setError(null);
            setNotice(null);
            clearFieldErrors();
          }}
        />

        <div className="space-y-5">
          <Button
            size="lg"
            fullWidth
            loading={pending === 'google'}
            disabled={busy}
            onClick={() => void run('google', onSignInWithGoogle, { staysBusyOnSuccess: true })}
            icon={<GoogleMark />}
            className="gap-2.5!"
          >
            Continue with Google
          </Button>

          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="grow h-px bg-slate-900/10 dark:bg-white/10" />
            <span className="text-2xs text-slate-500 dark:text-slate-400">or with email</span>
            <span className="grow h-px bg-slate-900/10 dark:bg-white/10" />
          </div>

          <form noValidate onSubmit={isLogin ? handleSignIn : handleRegister} className="space-y-4">
            <AnimatePresence initial={false}>
              {!isLogin && (
                <motion.div
                  key="name"
                  variants={collapse}
                  initial="closed"
                  animate="open"
                  exit="closed"
                  className="overflow-hidden -mx-1 px-1 mb-0"
                >
                  <StyledInput
                    containerClassName="pb-4"
                    id="auth-name-input"
                    label="Your name"
                    type="text"
                    maxLength={80}
                    autoComplete="name"
                    value={regName}
                    error={nameError}
                    onChange={(e) => {
                      setRegName(e.target.value);
                      if (nameError) setNameError('');
                    }}
                    placeholder="Kevin Lee"
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <StyledInput
              id="auth-email-input"
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              error={emailError}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError('');
              }}
              placeholder="you@example.com"
            />
            <div className="relative">
              <PasswordField
                id="auth-password-input"
                label="Password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={password}
                error={passwordError}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError('');
                }}
                placeholder={isLogin ? undefined : `At least ${MIN_PASSWORD_LENGTH} characters`}
              />
              {isLogin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleForgotPassword}
                  className="absolute right-0 top-0 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-45 before:absolute before:-inset-x-2 before:-top-4 before:-bottom-1.5"
                >
                  Forgot password?
                </button>
              )}
            </div>

            <FormAlertBanner
              message={error || authError}
              variant="error"
              onDismiss={error ? () => setError(null) : undefined}
            />
            <FormAlertBanner message={notice} variant="success" onDismiss={() => setNotice(null)} />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={pending === 'email'}
              disabled={busy}
            >
              {isLogin ? 'Sign in' : 'Create account'}
            </Button>
          </form>

          <div className="space-y-2 text-2xs text-slate-500 dark:text-slate-400 text-pretty">
            {!isLogin && <p>We&apos;ll email you a link to confirm your address before you start.</p>}
            <p>
              Club members can see your name, match history and which sessions you join. You can delete your
              profile at any time in Settings.
            </p>
          </div>

          {isDevEnvironment && onDevLogin && <DevQuickAccess disabled={busy} onSelect={onDevLogin} />}
        </div>
      </div>
    </AuthLayout>
  );
};
