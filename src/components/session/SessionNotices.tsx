import React from 'react';
import { Banknote, CheckCircle2, Clock, CreditCard, Sparkles, Ticket, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import type { SessionRsvp } from '../../types';
import { getRsvpCashPaid, getRsvpWalletLedger } from '../../utils/badmintonLogic';
import { describeWalletPaidMethod, type WalletCoverage } from '../../utils/walletPreview';
import { Button } from '../ui/Button';
import { EASE_OUT } from '../ui/motion';

type Money = (amount: number) => string;

const TONES = {
  neutral: { card: 'surface', icon: 'bg-slate-900/6 dark:bg-white/9 text-slate-700 dark:text-slate-300' },
  brand: { card: 'surface', icon: 'bg-emerald-100/90 dark:bg-emerald-400/14 text-emerald-700 dark:text-emerald-300' },
  warning: {
    card: 'rounded-2xl bg-amber-100/80 dark:bg-amber-400/10',
    icon: 'bg-amber-200/80 dark:bg-amber-400/16 text-amber-800 dark:text-amber-300',
  },
  info: {
    card: 'rounded-2xl bg-blue-100/60 dark:bg-blue-400/10',
    icon: 'bg-blue-200/60 dark:bg-blue-400/16 text-blue-800 dark:text-blue-300',
  },
  danger: {
    card: 'rounded-2xl bg-rose-100/70 dark:bg-rose-400/10',
    icon: 'bg-rose-200/70 dark:bg-rose-400/16 text-rose-800 dark:text-rose-300',
  },
};

interface NoticeProps {
  tone?: keyof typeof TONES;
  icon: React.ReactNode;
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
}

/** One thing the viewer should know about this session, with at most one action. */
export const Notice: React.FC<NoticeProps> = ({ tone = 'neutral', icon, title, children, action }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.28, ease: EASE_OUT }}
    className={`${TONES[tone].card} p-4 flex flex-wrap sm:flex-nowrap items-center gap-x-3.5 gap-y-3`}
  >
    <span
      aria-hidden="true"
      className={`size-10 rounded-xl inline-flex items-center justify-center shrink-0 self-start [&_svg]:size-5 ${TONES[tone].icon}`}
    >
      {icon}
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
      {children && <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{children}</p>}
    </div>
    {action && <div className="shrink-0 max-sm:w-full max-sm:[&>button]:w-full">{action}</div>}
  </motion.div>
);

interface MySettlementProps {
  rsvp: SessionRsvp;
  /** The club owner who is left out of billing owes nothing whatever the row says. */
  notBilled: boolean;
  recipientName: string;
  money: Money;
  onPay: () => void;
  onViewDetails: () => void;
}

/** What I owe for a finalized session, and what to do about it. */
export const MySettlement: React.FC<MySettlementProps> = ({
  rsvp,
  notBilled,
  recipientName,
  money,
  onPay,
  onViewDetails,
}) => {
  const status = notBilled ? 'paid' : rsvp.paidStatus;
  const { walletCreditApplied, grossFeeShare } = getRsvpWalletLedger(rsvp);
  const alreadyPaid = getRsvpCashPaid(rsvp);

  if (status === 'unpaid' && rsvp.feeShare > 0) {
    const rejected = rsvp.paidMethod === 'Rejected';
    return (
      <Notice
        tone={rejected ? 'danger' : 'warning'}
        icon={<Banknote />}
        title={
          rejected
            ? `Your ${money(rsvp.feeShare)} has not arrived`
            : `Your share is ${money(rsvp.feeShare)}`
        }
        action={
          <Button variant="primary" size="lg" icon={<CreditCard />} onClick={onPay}>
            Pay {money(rsvp.feeShare)}
          </Button>
        }
      >
        {alreadyPaid > 0 && `${money(alreadyPaid)} is already confirmed; this is what is left. `}
        {walletCreditApplied > 0 &&
          `${money(walletCreditApplied)} credit came off your ${money(grossFeeShare)} share. `}
        {rejected
          ? `${recipientName} could not find your transfer. Check it, then send it again.`
          : `Transfer it to ${recipientName}, then tell them it is sent.`}
      </Notice>
    );
  }

  if (status === 'pending_approval') {
    return (
      <Notice
        tone="info"
        icon={<Clock />}
        title={`${money(rsvp.feeShare)} reported as paid`}
        action={<Button onClick={onViewDetails}>Transfer details</Button>}
      >
        Waiting for {recipientName} to confirm it arrived.
      </Notice>
    );
  }

  return (
    <Notice
      tone="brand"
      icon={<CheckCircle2 />}
      title={notBilled ? 'You are not billed for this session' : `Your ${money(rsvp.feeShare)} share is settled`}
    >
      {notBilled
        ? 'This club leaves its owner out of the split.'
        : rsvp.paidMethod?.startsWith('Club Owner')
        ? 'You run the club, so it counts as paid.'
        : describeWalletPaidMethod(rsvp.paidMethod || 'Received', money)}
    </Notice>
  );
};

interface CoverageNoteProps {
  coverage: WalletCoverage;
  joined: boolean;
  guests: number;
  passes: number;
  creditBalance: number;
  clubName: string;
  /** Dates of the earlier open sessions that will use the benefit first. */
  earlierSessions: string;
  money: Money;
}

/** What the player's pass, credit or fee waiver will do for this session, before anyone is billed. */
export const CoverageNote: React.FC<CoverageNoteProps> = ({
  coverage,
  joined,
  guests,
  passes,
  creditBalance,
  clubName,
  earlierSessions,
  money,
}) => {
  const guestWord = guests === 1 ? 'guest' : 'guests';
  const passCount = `${passes} free ${passes === 1 ? 'pass' : 'passes'}`;

  if (coverage.kind === 'waiver') {
    return (
      <Notice tone="brand" icon={<Sparkles />} title={joined ? 'Your fee is waived' : `${clubName} waives your fee`}>
        {joined ? 'You will not be charged for this session.' : 'Join and you will not be charged.'}
      </Notice>
    );
  }
  if (coverage.kind === 'pass') {
    return (
      <Notice
        tone="brand"
        icon={<Ticket />}
        title={joined ? 'A free pass covers this session' : 'A free pass can cover this session'}
      >
        {joined
          ? `You owe nothing${
              guests > 0 ? `, and your credit covers your ${guestWord}` : ''
            }. The pass is used when the host finalizes the split, and comes back if you cancel in time.`
          : `You have ${passCount}. One pass covers your own spot; guests are still billed to you.`}
      </Notice>
    );
  }
  if (coverage.kind === 'pass_guest') {
    return (
      <Notice tone="brand" icon={<Ticket />} title="A free pass covers your spot">
        A pass covers one player, so you pay about {money(coverage.youPay)} for your {guestWord}. The pass is used
        when the host finalizes the split, and comes back if you cancel in time.
      </Notice>
    );
  }
  if (coverage.kind === 'credit_full' || coverage.kind === 'credit_partial') {
    if (!joined) {
      return (
        <Notice tone="brand" icon={<Wallet />} title={`You have ${money(creditBalance)} credit`}>
          It comes off your share when the host finalizes the split, so you only pay what is left.
        </Notice>
      );
    }
    return coverage.kind === 'credit_full' ? (
      <Notice tone="brand" icon={<Wallet />} title="Your credit covers this session">
        About {money(coverage.creditUsed)} of your {money(creditBalance)} is used after the match. Nothing to pay.
      </Notice>
    ) : (
      <Notice tone="brand" icon={<Wallet />} title="Your credit covers part of your share">
        {money(coverage.creditUsed)} is used after the match, which leaves about {money(coverage.youPay)} to pay the
        host.
      </Notice>
    );
  }
  // Benefits exist but are reserved for the player's earlier sessions.
  return (
    <Notice
      icon={passes > 0 ? <Ticket /> : <Wallet />}
      title={passes > 0 ? 'Your passes go to earlier sessions first' : 'Your credit goes to earlier sessions first'}
    >
      {passes > 0
        ? `Your ${passCount} ${passes === 1 ? 'is' : 'are'} set aside for ${earlierSessions}. Leave there if you would rather use one here.`
        : `Your ${money(creditBalance)} is set aside for ${earlierSessions}.`}
    </Notice>
  );
};
