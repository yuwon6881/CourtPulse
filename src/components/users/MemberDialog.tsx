import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import type { Club, PlayerBenefitWallet, Session, SessionRsvp } from '../../types';
import type { ActionResult } from '../../utils/walletLedger';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { EditOweAmountModal, PartialPaymentModal } from '../PaymentActionModals';
import { Avatar } from '../ui/Avatar';
import { Button, IconButton } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog';
import { SegmentedControl } from '../ui/FormControls';
import { EASE_OUT, SPRING } from '../ui/motion';
import { MemberConfirm, type PendingConfirm } from './MemberConfirm';
import { MemberDetails } from './MemberDetails';
import { MemberPayments } from './MemberPayments';
import { MemberWallet } from './MemberWallet';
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
  onRejectBill?: (rsvpId: string) => Promise<boolean>;
  onPartPayment?: (rsvpId: string, amountPaid: number, method?: string) => Promise<ActionResult>;
  onChangeAmount?: (
    rsvpId: string,
    updates: { remainingOwed: number; cashPaidAmount?: number; paidMethod?: string }
  ) => Promise<ActionResult>;
  onOpenProfile?: (playerId: string) => void;
  onOpenSession?: (sessionId: string) => void;
  onUpdateWallet?: (playerId: string, updates: Partial<PlayerBenefitWallet>, clubId?: string) => void;
}

interface BillTarget {
  rsvp: SessionRsvp;
  sessionTitle: string;
}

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
  onRejectBill,
  onPartPayment,
  onChangeAmount,
  onOpenProfile,
  onOpenSession,
  onUpdateWallet,
}) => {
  const id = useId();
  const formId = `${id}-details`;
  const player = person?.player;
  const initialOwnedClubId = person?.ownedClub?.id ?? 'NONE';

  const [chosenTab, setTab] = useState<MemberTab>('payments');
  const [busy, setBusy] = useState<string | null>(null);
  /** What "Confirm all" is saving. The bills leave the list at once, so the button keeps its own words. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [ownedClubId, setOwnedClubId] = useState('NONE');
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [partTarget, setPartTarget] = useState<BillTarget | null>(null);
  const [amountTarget, setAmountTarget] = useState<BillTarget | null>(null);

  // Start clean each time someone is opened.
  const openId = player?.id ?? null;
  const [shownFor, setShownFor] = useState<string | null>(null);
  if (openId !== shownFor) {
    setShownFor(openId);
    if (player) {
      setTab('payments');
      setBusy(null);
      setFeedback(null);
      setName(player.name);
      setNameError(undefined);
      setOwnedClubId(initialOwnedClubId);
    }
  }

  const feedbackTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(feedbackTimer.current), []);
  const tell = (message: string) => {
    window.clearTimeout(feedbackTimer.current);
    setFeedback(message);
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 2600);
  };

  const club = ledger?.club;
  const summary = ledger?.summary;
  const money = (n: number) => formatClubCurrency(n, club);
  const tab: MemberTab = !ledger ? 'details' : chosenTab === 'wallet' && !onUpdateWallet ? 'payments' : chosenTab;
  const debts = summary?.debts ?? [];
  const openTotal = summary ? Math.round((summary.totalUnpaid + summary.totalPending) * 100) / 100 : 0;
  const allPending = debts.length > 0 && debts.every((d) => d.rsvp.paidStatus === 'pending_approval');
  const hasProfileChanges =
    isSiteAdmin && Boolean(player) && (name.trim() !== player?.name || ownedClubId !== initialOwnedClubId);

  const confirmAll = async () => {
    if (!player || !club) return;
    setBusy('all');
    setConfirming(`Saving ${debts.length} payments`);
    try {
      if (await onConfirmAll(player.id, 'Received', club.id)) {
        tell(`${debts.length} bills marked as paid, ${money(openTotal)}`);
      }
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  const confirmBill = async (rsvp: SessionRsvp, session: Session) => {
    if (!onConfirmBill) return;
    setBusy(rsvp.id);
    try {
      if (await onConfirmBill(rsvp.id, 'Received')) {
        tell(`${money(rsvp.feeShare)} received for ${session.title}`);
      }
    } finally {
      setBusy(null);
    }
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
      case 'resetCredit':
        if (!club || !onUpdateWallet) return;
        onUpdateWallet(player.id, { creditBalance: 0 }, club.id);
        tell(`Credit set to ${money(0)}`);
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
      <Dialog open={Boolean(person)} onClose={onClose} labelledBy={`${id}-title`} size="lg">
        {person && player && (
          <>
            <div className="shrink-0 pt-1.5 sm:pt-5 pb-4 space-y-4">
              <div className="pl-5 pr-3 sm:pl-6 sm:pr-4 flex items-center gap-3">
                <Avatar name={player.name} seed={player.id} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2
                    id={`${id}-title`}
                    className="text-lg leading-tight font-bold font-display text-slate-900 dark:text-white line-clamp-2"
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
                      ...(onUpdateWallet ? [{ value: 'wallet' as const, label: 'Credit' }] : []),
                      { value: 'details', label: 'Details' },
                    ]}
                    value={tab}
                    onChange={setTab}
                  />
                </div>
              )}
            </div>

            <DialogBody className={ledger ? 'min-h-72 sm:min-h-96 pt-3' : ''}>
              <motion.div
                key={tab}
                initial={ledger ? { opacity: 0, y: 6 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
              >
                {tab === 'payments' && club && summary && (
                  <MemberPayments
                    club={club}
                    summary={summary}
                    busy={busy}
                    onConfirm={onConfirmBill ? (rsvp, session) => void confirmBill(rsvp, session) : undefined}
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
                {tab === 'wallet' && club && summary && onUpdateWallet && (
                  <MemberWallet
                    club={club}
                    playerName={player.name}
                    wallet={summary.clubWallet}
                    onChange={(updates, done) => {
                      onUpdateWallet(player.id, updates, club.id);
                      tell(done);
                    }}
                    onResetCredit={() => setPending({ kind: 'resetCredit' })}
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
              </motion.div>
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
                <Button variant="primary" loading>
                  {confirming}
                </Button>
              ) : tab === 'payments' && debts.length > 1 ? (
                <>
                  {summary && summary.pendingCount > 1 && onRejectAll && (
                    <Button variant="destructive" disabled={Boolean(busy)} onClick={() => setPending({ kind: 'rejectAll' })}>
                      None received
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    disabled={Boolean(busy)}
                    onClick={() => void confirmAll()}
                  >
                    {allPending ? 'Confirm all' : 'Mark all as paid'} ({money(openTotal)})
                  </Button>
                </>
              ) : (
                <Button onClick={onClose}>Done</Button>
              )}
            </DialogFooter>
          </>
        )}
      </Dialog>

      <MemberConfirm
        pending={pending}
        player={player}
        ledgerClub={club}
        creditBalance={summary?.clubWallet.creditBalance ?? 0}
        money={money}
        onCancel={() => setPending(null)}
        onConfirm={runConfirmed}
      />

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
