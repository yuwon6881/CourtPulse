import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import type { Club, OutstandingDebtItem, SessionRsvp } from '../../types';
import type { ActionResult } from '../../utils/walletLedger';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { plural } from '../clubs/clubFormat';
import { EditOweAmountModal, PartialPaymentModal } from '../PaymentActionModals';
import { Avatar } from '../ui/Avatar';
import { Button, IconButton } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog';
import { SegmentedControl } from '../ui/FormControls';
import { hapticTap, SPRING } from '../ui/motion';
import { TabPanel } from '../ui/TabPanel';
import { TakeBackDialog } from '../wallet/TakeBackDialog';
import { useWalletChange, type ChangeWallet } from '../wallet/WalletChangeDialog';
import { MemberConfirm, type PendingConfirm } from './MemberConfirm';
import { MemberDetails } from './MemberDetails';
import { MemberPayments } from './MemberPayments';
import { MemberWallet } from './MemberWallet';
import { paymentButtonLabel, resolvePaymentTargets } from './paymentSelection';
import type { DirectoryPerson } from './types';
import type { ClubMemberSummary } from './useClubLedger';

type MemberTab = 'payments' | 'wallet' | 'details';

interface MemberDialogProps {
  /** Null when closed. */
  person: DirectoryPerson | null;
  /** Present when opened from the ledger: the owner's club and this member's money in it. */
  ledger?: { club: Club; summary: ClubMemberSummary };
  clubs: Club[];
  activePlayerId: string;
  isSiteAdmin: boolean;
  playerCount: number;
  onClose: () => void;
  onSave: (person: DirectoryPerson, name: string, ownedClubId: string) => Promise<void>;
  onDelete: (playerId: string) => Promise<void>;
  onRemoveFromClub?: (playerId: string, clubId: string) => Promise<void>;
  /** The payment actions resolve to whether they were saved; a failure has already been reported. */
  onConfirmAll: (playerId: string, method: string, clubId?: string) => Promise<boolean>;
  onRejectAll?: (playerId: string, clubId?: string) => Promise<boolean>;
  onConfirmBill?: (rsvpId: string, method: string) => Promise<boolean>;
  /** Several bills, but not all of them, in one go. Left out, bills cannot be picked one by one. */
  onConfirmBills?: (rsvpIds: string[], method: string) => Promise<boolean>;
  onRejectBill?: (rsvpId: string) => Promise<boolean>;
  onPartPayment?: (rsvpId: string, amountPaid: number, method?: string) => Promise<ActionResult>;
  onChangeAmount?: (
    rsvpId: string,
    updates: { remainingOwed: number; cashPaidAmount?: number; paidMethod?: string }
  ) => Promise<ActionResult>;
  onOpenProfile?: (playerId: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onChangeWallet?: ChangeWallet;
  /** Takes a pass, credit or a waiver back off one bill. */
  onTakeBackWalletUse?: (rsvpId: string) => Promise<boolean>;
}

interface BillTarget {
  rsvp: SessionRsvp;
  sessionTitle: string;
}

/** How long the button says what was received before it offers the next bills. */
const RECEIVED_MS = 1400;

/** One person: their bills and credit when opened from the ledger, their account details for a site admin. */
export const MemberDialog: React.FC<MemberDialogProps> = ({
  person,
  ledger,
  clubs,
  activePlayerId,
  isSiteAdmin,
  playerCount,
  onClose,
  onSave,
  onDelete,
  onRemoveFromClub,
  onConfirmAll,
  onRejectAll,
  onConfirmBill,
  onConfirmBills,
  onRejectBill,
  onPartPayment,
  onChangeAmount,
  onOpenProfile,
  onOpenSession,
  onChangeWallet,
  onTakeBackWalletUse,
}) => {
  const id = useId();
  const formId = `${id}-details`;
  const player = person?.player;
  const initialOwnedClubId = person?.ownedClub?.id ?? 'NONE';

  const [chosenTab, setTab] = useState<MemberTab>('payments');
  /** Bills ticked in the list; with none ticked the button settles all of them. */
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** What is being saved. The bills leave the list at once, so the button keeps its own words. */
  const [confirming, setConfirming] = useState<{ label: string; amount: string } | null>(null);
  /** Shown on the button for a moment after a save, so a second tap cannot settle the next bills. */
  const [received, setReceived] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [ownedClubId, setOwnedClubId] = useState('NONE');
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [partTarget, setPartTarget] = useState<BillTarget | null>(null);
  const [amountTarget, setAmountTarget] = useState<BillTarget | null>(null);
  const [takeBack, setTakeBack] = useState<OutstandingDebtItem | null>(null);

  // Start clean each time someone is opened.
  const openId = player?.id ?? null;
  const [shownFor, setShownFor] = useState<string | null>(null);
  if (openId !== shownFor) {
    setShownFor(openId);
    if (player) {
      setTab('payments');
      setPicked(new Set());
      setReceived(null);
      setFeedback(null);
      setName(player.name);
      setNameError(undefined);
      setOwnedClubId(initialOwnedClubId);
    }
  }

  const feedbackTimer = useRef<number | undefined>(undefined);
  const receivedTimer = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      window.clearTimeout(feedbackTimer.current);
      window.clearTimeout(receivedTimer.current);
    },
    []
  );
  const tell = (message: string) => {
    window.clearTimeout(feedbackTimer.current);
    setFeedback(message);
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 2600);
  };

  const club = ledger?.club;
  const summary = ledger?.summary;
  const money = (n: number) => formatClubCurrency(n, club);
  const tab: MemberTab = !ledger ? 'details' : chosenTab === 'wallet' && !onChangeWallet ? 'payments' : chosenTab;
  const debts = summary?.debts ?? [];
  const hasProfileChanges =
    isSiteAdmin && Boolean(player) && (name.trim() !== player?.name || ownedClubId !== initialOwnedClubId);

  const targets = resolvePaymentTargets(debts, picked);
  const walletChange = useWalletChange(
    player && club && summary && onChangeWallet
      ? {
          club,
          player,
          wallet: summary.clubWallet,
          // The ledger lists the newest first
          bills: [...debts].reverse(),
          onChange: onChangeWallet,
          onDone: tell,
        }
      : null
  );

  const pick = (rsvpId: string) => {
    hapticTap();
    setReceived(null);
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(rsvpId)) next.add(rsvpId);
      return next;
    });
  };

  const settle = async () => {
    if (!player || !club || confirming || received) return;
    const { bills, total, everything } = targets;
    if (bills.length === 0) return;
    setConfirming({ label: `Saving ${plural(bills.length, 'payment')}`, amount: money(total) });
    try {
      const saved =
        bills.length === 1 && onConfirmBill
          ? await onConfirmBill(bills[0].rsvp.id, 'Received')
          : everything || !onConfirmBills
            ? await onConfirmAll(player.id, 'Received', club.id)
            : await onConfirmBills(bills.map((d) => d.rsvp.id), 'Received');
      if (!saved) return;
      setPicked(new Set());
      hapticTap([10, 40, 14]);
      setReceived(`${money(total)} received`);
      window.clearTimeout(receivedTimer.current);
      receivedTimer.current = window.setTimeout(() => setReceived(null), RECEIVED_MS);
    } finally {
      setConfirming(null);
    }
  };

  const askReject = () => {
    const only = targets.bills.length === 1 && onRejectBill ? targets.bills[0] : null;
    setPending(only ? { kind: 'rejectBill', rsvp: only.rsvp } : { kind: 'rejectAll' });
  };

  const runConfirmed = async (step: PendingConfirm) => {
    setPending(null);
    if (!player) return;
    switch (step.kind) {
      case 'delete':
        onClose();
        await onDelete(player.id);
        break;
      case 'removeFromClub':
        await onRemoveFromClub?.(player.id, step.club.id);
        break;
      case 'rejectAll':
        if (!onRejectAll) return;
        if (await onRejectAll(player.id, club?.id)) tell('Reported payments are back to unpaid');
        break;
      case 'rejectBill':
        if (!onRejectBill) return;
        if (await onRejectBill(step.rsvp.id)) {
          tell(`${money(step.rsvp.feeShare)} bill is back to unpaid`);
        }
        break;
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    // Only a site admin may rename anyone or hand over a club; the server refuses it too.
    if (!isSiteAdmin || !person || saving) return;
    if (!name.trim()) {
      setNameError('Enter their name.');
      return;
    }
    setSaving(true);
    try {
      await onSave(person, name.trim(), ownedClubId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog
        open={Boolean(person)}
        onClose={onClose}
        labelledBy={`${id}-title`}
        size="lg"
        // One height for every tab, so the tabs stay under the finger that pressed them.
        className={ledger ? 'h-[88dvh] sm:h-[44rem]' : ''}
      >
        {person && player && (
          <>
            <div className="shrink-0 pt-1.5 sm:pt-5 pb-4 space-y-4">
              <div className="pl-5 pr-3 sm:pl-6 sm:pr-4 flex items-center gap-3">
                <Avatar name={player.name} seed={player.id} size="lg" className="max-[20rem]:hidden!" />
                <div className="min-w-0 flex-1">
                  <h2
                    id={`${id}-title`}
                    className="text-lg leading-tight font-bold font-display text-slate-900 dark:text-white line-clamp-2 break-words"
                  >
                    {player.name}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {player.playerTag}, rated <span className="font-mono">{player.ratingScore}</span>
                    {!ledger && (
                      <span className="max-sm:hidden">
                        , won <span className="font-mono">{player.wins}</span>, lost{' '}
                        <span className="font-mono">{player.losses}</span>
                      </span>
                    )}
                  </p>
                </div>
                <div className="self-start flex items-center shrink-0">
                  {onOpenProfile && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        onClose();
                        onOpenProfile(player.id);
                      }}
                    >
                      Profile
                    </Button>
                  )}
                  <IconButton label="Close dialog" size="sm" onClick={onClose}>
                    <X />
                  </IconButton>
                </div>
              </div>
              {ledger && (
                <div className="px-5 sm:px-6">
                  <SegmentedControl<MemberTab>
                    fullWidth
                    options={[
                      { value: 'payments', label: 'Payments', count: debts.length || undefined },
                      ...(onChangeWallet ? [{ value: 'wallet' as const, label: 'Credit' }] : []),
                      { value: 'details', label: 'Details' },
                    ]}
                    value={tab}
                    onChange={setTab}
                  />
                </div>
              )}
            </div>

            <DialogBody scrollKey={tab} className={ledger ? 'pt-3' : ''}>
              <TabPanel id={tab}>
                {tab === 'payments' && club && summary && (
                  <MemberPayments
                    club={club}
                    summary={summary}
                    picked={picked}
                    onPick={onConfirmBill && onConfirmBills ? pick : undefined}
                    busy={confirming !== null}
                    onPartPayment={
                      onPartPayment
                        ? (rsvp, session) => setPartTarget({ rsvp, sessionTitle: session.title })
                        : undefined
                    }
                    onChangeAmount={
                      onChangeAmount
                        ? (rsvp, session) => setAmountTarget({ rsvp, sessionTitle: session.title })
                        : undefined
                    }
                    onReject={onRejectBill ? (rsvp) => setPending({ kind: 'rejectBill', rsvp }) : undefined}
                    onTakeBack={
                      onTakeBackWalletUse ? (rsvp, session) => setTakeBack({ rsvp, session }) : undefined
                    }
                    onOpenSession={
                      onOpenSession
                        ? (sessionId) => {
                            onClose();
                            onOpenSession(sessionId);
                          }
                        : undefined
                    }
                  />
                )}
                {tab === 'wallet' && club && summary && onChangeWallet && (
                  <MemberWallet
                    club={club}
                    wallet={summary.clubWallet}
                    unpaidCount={summary.unpaidCount}
                    onRequest={walletChange.request}
                    onClearCredit={walletChange.clearCredit}
                  />
                )}
                {tab === 'details' && (
                  <MemberDetails
                    player={player}
                    clubs={clubs}
                    joinedClubs={person.joinedClubs}
                    ownedClub={person.ownedClub}
                    edit={
                      isSiteAdmin
                        ? {
                            formId,
                            name,
                            nameError,
                            ownedClubId,
                            onName: (next) => {
                              setName(next);
                              setNameError(undefined);
                            },
                            onOwnedClub: setOwnedClubId,
                            onSubmit: (e) => void save(e),
                          }
                        : undefined
                    }
                    canRemoveFrom={(c) =>
                      Boolean(onRemoveFromClub) &&
                      c.clubOwnerPlayerId !== player.id &&
                      (isSiteAdmin || c.clubOwnerPlayerId === activePlayerId)
                    }
                    onRemoveFrom={(c) => setPending({ kind: 'removeFromClub', club: c })}
                    onDelete={
                      isSiteAdmin && player.id !== activePlayerId && playerCount > 1
                        ? () => setPending({ kind: 'delete' })
                        : undefined
                    }
                  />
                )}
              </TabPanel>
            </DialogBody>

            {/* Floats above the actions, so saying what happened never moves the bills. */}
            <div role="status" className="relative z-10 shrink-0">
              <AnimatePresence initial={false}>
                {feedback && (
                  <motion.p
                    key={feedback}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0.14 } }}
                    transition={SPRING.snappy}
                    className="pointer-events-none absolute inset-x-5 sm:inset-x-6 bottom-3 mx-auto w-fit rounded-xl bg-emerald-800 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg flex items-center gap-2"
                  >
                    <Check className="size-4 shrink-0" aria-hidden="true" />
                    {feedback}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>

            <DialogFooter>
              {tab === 'details' && isSiteAdmin ? (
                <>
                  <Button onClick={onClose}>Cancel</Button>
                  <Button type="submit" form={formId} variant="primary" loading={saving} disabled={!hasProfileChanges}>
                    Save changes
                  </Button>
                </>
              ) : tab === 'payments' && confirming ? (
                <Button variant="primary" size="lg" fullWidth loading>
                  {confirming.label}
                  <span className="font-mono opacity-85">{confirming.amount}</span>
                </Button>
              ) : tab === 'payments' && received ? (
                <p
                  role="status"
                  className="w-full h-12 sm:h-11 flex items-center justify-center gap-2 rounded-xl bg-emerald-100 dark:bg-emerald-400/14 text-sm font-semibold text-emerald-900 dark:text-emerald-200"
                >
                  <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={SPRING.pop} aria-hidden="true">
                    <Check className="size-[18px]" strokeWidth={2.5} />
                  </motion.span>
                  {received}
                </p>
              ) : tab === 'payments' && targets.bills.length > 0 ? (
                <>
                  {targets.canReject && (onRejectBill || onRejectAll) && (
                    <Button size="lg" onClick={askReject}>
                      {targets.bills.length > 1 ? 'None received' : 'Not received'}
                    </Button>
                  )}
                  <Button variant="primary" size="lg" className="sm:min-w-60" onClick={() => void settle()}>
                    {paymentButtonLabel(targets)}
                    <span className="font-mono opacity-85">{money(targets.total)}</span>
                  </Button>
                </>
              ) : (
                <Button size="lg" onClick={onClose}>
                  Done
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </Dialog>

      <MemberConfirm
        pending={pending}
        player={player}
        ledgerClub={club}
        money={money}
        onCancel={() => setPending(null)}
        onConfirm={runConfirmed}
      />

      {walletChange.dialog}
      {club && onTakeBackWalletUse && (
        <TakeBackDialog
          club={club}
          bill={takeBack}
          onCancel={() => setTakeBack(null)}
          onConfirm={onTakeBackWalletUse}
          onDone={tell}
        />
      )}

      {club && onPartPayment && (
        <PartialPaymentModal
          rsvp={partTarget?.rsvp || null}
          club={club}
          sessionTitle={partTarget?.sessionTitle}
          onClose={() => setPartTarget(null)}
          onConfirm={async (rsvpId, amountPaid, method) => {
            const res = await onPartPayment(rsvpId, amountPaid, method);
            if (res.ok) tell(`Recorded a ${money(amountPaid)} part payment`);
            return res;
          }}
        />
      )}

      {club && onChangeAmount && (
        <EditOweAmountModal
          rsvp={amountTarget?.rsvp || null}
          club={club}
          sessionTitle={amountTarget?.sessionTitle}
          onClose={() => setAmountTarget(null)}
          onConfirm={async (rsvpId, updates) => {
            const res = await onChangeAmount(rsvpId, updates);
            if (res.ok) tell(`Bill changed, ${money(updates.remainingOwed)} owed`);
            return res;
          }}
        />
      )}
    </>
  );
};
