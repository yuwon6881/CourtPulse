import React from 'react';
import { Check, Lock, Minus, Plus, UserPlus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { RsvpStatus } from '../../types';
import type { evaluateJoinWindow, evaluateTapOutWindow } from '../../utils/badmintonLogic';
import { Button, IconButton } from '../ui/Button';
import { SPRING } from '../ui/motion';

const MAX_GUESTS = 4;

interface RsvpPanelProps {
  /** The viewer's current answer; undefined before they have given one. */
  status: RsvpStatus | undefined;
  guests: number;
  spotsLeft: number;
  /** An answer is being saved. Taps meanwhile still count, so nothing here goes grey for it. */
  busy: boolean;
  /** Organisers can always edit; players only until the session starts. */
  canAnswer: boolean;
  canRemoveGuest: boolean;
  joinWindow: ReturnType<typeof evaluateJoinWindow>;
  policy: ReturnType<typeof evaluateTapOutWindow>;
  error: string | null;
  /** Join, or change how many guests come along. */
  onGoing: (guests: number) => void;
  onLeave: () => void;
}

/** Join, bring a guest or leave. Lives on the court panel of an upcoming session. */
export const RsvpPanel: React.FC<RsvpPanelProps> = ({
  status,
  guests,
  spotsLeft,
  busy,
  canAnswer,
  canRemoveGuest,
  joinWindow,
  policy,
  error,
  onGoing,
  onLeave,
}) => {
  const going = status === 'going';
  // A plus button that stops working has to say why
  const guestStop =
    !canAnswer || guests === 0
      ? ''
      : guests >= MAX_GUESTS
      ? ` ${MAX_GUESTS} is the most one player can bring.`
      : spotsLeft < 1
      ? ' The session is full, so there is no room for another.'
      : '';
  // The waiting-for-start-time notice reads the same in both places: say it once.
  const showPolicy = !(policy.phase === 'unavailable' && joinWindow.reason === policy.policySummary);

  return (
    <div className="space-y-3">
      <AnimatePresence mode="popLayout" initial={false}>
        {going ? (
          <motion.div
            key="going"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING.pop}
            className="space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <motion.span
                initial={{ scale: 0.3 }}
                animate={{ scale: 1 }}
                transition={{ ...SPRING.pop, delay: 0.05 }}
                className="size-9 rounded-full bg-white text-emerald-800 inline-flex items-center justify-center shrink-0"
              >
                <Check className="size-5" strokeWidth={3} aria-hidden="true" />
              </motion.span>
              <span className="min-w-0">
                <span className="block text-base font-bold">You're in</span>
                {showPolicy && <span className="block text-2xs text-white/85">{policy.policySummary}</span>}
              </span>
            </div>
            <div className="flex gap-2">
              {guests === 0 ? (
                <Button
                  variant="onCourtQuiet"
                  size="lg"
                  className="flex-1 px-3!"
                  icon={<UserPlus />}
                  disabled={spotsLeft < 1 || !canAnswer}
                  title="Bring someone without an account. Their share is billed to you."
                  onClick={() => onGoing(1)}
                >
                  Add guest
                </Button>
              ) : (
                <div className="flex-1 h-12 sm:h-11 rounded-xl bg-white/14 flex items-center justify-between px-0.5">
                  <IconButton
                    label="Remove one guest"
                    title={canRemoveGuest ? 'Remove one guest' : 'Guests can only be removed while cancelling is free'}
                    variant="onCourtQuiet"
                    className="bg-transparent!"
                    disabled={!canRemoveGuest}
                    onClick={() => onGoing(Math.max(0, guests - 1))}
                  >
                    <Minus />
                  </IconButton>
                  <span className="text-xs font-semibold whitespace-nowrap" aria-live="polite">
                    {guests} {guests === 1 ? 'guest' : 'guests'}
                  </span>
                  <IconButton
                    label="Add another guest"
                    variant="onCourtQuiet"
                    className="bg-transparent!"
                    disabled={spotsLeft < 1 || guests >= MAX_GUESTS || !canAnswer}
                    onClick={() => onGoing(Math.min(MAX_GUESTS, guests + 1))}
                  >
                    <Plus />
                  </IconButton>
                </div>
              )}
              <Button
                variant="onCourtQuiet"
                size="lg"
                className="flex-1 px-3!"
                icon={policy.canTapOut ? undefined : <Lock />}
                disabled={!policy.canTapOut}
                title={policy.canTapOut ? undefined : policy.policySummary}
                onClick={onLeave}
              >
                {!policy.canTapOut
                  ? 'Too late to leave'
                  : policy.isPenaltyWindow
                  ? `Leave, ${policy.penaltyPercent}% fee`
                  : 'Leave'}
              </Button>
            </div>
            {guests > 0 && (
              <p className="text-2xs text-white/85">
                Your {guests === 1 ? 'guest is' : 'guests are'} billed to you.{guestStop}
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="open"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className="space-y-2.5"
          >
            <Button
              variant="onCourt"
              size="lg"
              fullWidth
              icon={canAnswer && spotsLeft > 0 ? <UserPlus /> : undefined}
              loading={busy}
              disabled={spotsLeft < 1 || !canAnswer}
              onClick={() => onGoing(0)}
            >
              {!canAnswer ? 'Sign-ups closed' : spotsLeft < 1 ? 'Session full' : busy ? 'Joining' : 'Join session'}
            </Button>
            {canAnswer && spotsLeft > 1 && (
              <Button
                variant="onCourtQuiet"
                size="lg"
                fullWidth
                disabled={busy}
                title="Bring someone without an account. Their share is billed to you."
                onClick={() => onGoing(1)}
              >
                Join with a guest
              </Button>
            )}
            {showPolicy && <p className="text-2xs text-white/85">{policy.policySummary}</p>}
          </motion.div>
        )}
      </AnimatePresence>

      {!canAnswer && joinWindow.reason && <p className="text-2xs text-white/85">{joinWindow.reason}</p>}
      {status === 'late_out' && canAnswer && (
        <p className="text-2xs font-semibold text-white">
          You cancelled late. Rejoin before the start and the late fee goes away.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-black/30 px-3 py-2.5 text-xs font-semibold">
          {error}
        </p>
      )}
    </div>
  );
};
