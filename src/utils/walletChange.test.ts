/**
 * walletChange.test.ts
 *
 * What a wallet change does to bills that are already out: nothing, unless the organiser ticks them.
 * One test per situation an organiser can be in, on the functions the screen and the transaction share.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import type { OutstandingDebtItem, PlayerBenefitWallet, Session, SessionRsvp } from '../types.ts';
import { applyWalletToSingleRsvp, getRsvpAdjustment, getRsvpCashPaid } from './badmintonLogic.ts';
import {
  canPayBills, choiceForUpdate, computeWalletBillUse, computeWalletTakeBack, hasWalletUse, listWalletBills,
  pickAll, planWalletChange, STALE_BILL_MESSAGE,
} from './walletChange.ts';
import { applyWalletUpdate, computeManualWaiver, computePartialOrFullCashPayment } from './walletLedger.ts';

const wallet = (over: Partial<PlayerBenefitWallet> = {}): PlayerBenefitWallet => ({
  creditBalance: 0, freeSessionPasses: 0, waiveAllFees: false, ...over,
});

const session = (n: number, over: Partial<Session> = {}): Session => ({
  id: `s${n}`, clubId: 'c1', title: `Session ${n}`, venue: 'Hall', courtNumbers: '1',
  sessionDate: `2026-10-0${n}`, startTime: '19:00', endTime: '21:00', bookingStatus: 'completed',
  courtFee: 40, shuttlesUsed: 0, shuttleUnitCost: 0, shuttleFee: 0, maxPlayers: 8, organizerName: 'Host',
  paymentInfo: '', feeSplitFinalized: true, ownerId: 'o', ...over,
});

const row = (n: number, share: number, over: Partial<SessionRsvp> = {}): SessionRsvp => ({
  id: `r${n}`, clubId: 'c1', sessionId: `s${n}`, playerId: 'p1', playerName: 'Kevin', guestCount: 0,
  status: 'going', attendanceOutcome: 'present', penaltyPercentApplied: 0, feeShare: share,
  grossFeeShare: share, walletCreditApplied: 0, walletPassApplied: false, walletWaiverApplied: false,
  paidStatus: 'unpaid', paidMethod: 'pending', ownerId: 'o', ...over,
});

const bill = (n: number, share: number, over: Partial<SessionRsvp> = {}): OutstandingDebtItem => ({
  rsvp: row(n, share, over), session: session(n),
});

/** A bill of which part was paid in money. */
const partPaid = (n: number, share: number, cash: number): OutstandingDebtItem => ({
  rsvp: computePartialOrFullCashPayment({ serverRsvp: row(n, share), serverWallet: wallet(), amountPaid: cash }).rsvp,
  session: session(n),
});

const recalculate = (rsvp: SessionRsvp, w: PlayerBenefitWallet, gross: number) =>
  applyWalletToSingleRsvp({
    rsvp, grossFeeShare: gross, penaltyPercentApplied: 0, wallet: w, finalizeSplit: true,
  });

test('a new pass leaves every unpaid bill alone until one is ticked', () => {
  const bills = [bill(1, 11.25), bill(2, 13.83)];
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills, picks: [] });
  assert.equal(plan.uses.length, 0);
  assert.equal(plan.rows.size, 0);
  assert.deepEqual(plan.walletAfter, wallet({ freeSessionPasses: 1 }));
  assert.equal(plan.owedBefore, 25.08);
  assert.equal(plan.owedAfter, 25.08);
  assert.deepEqual(plan.bills.map((b) => b.state), ['available', 'available']);
});

test('no unpaid bill: there is nothing to ask', () => {
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills: [], picks: ['gone'] });
  assert.equal(plan.uses.length, 0);
  assert.equal(plan.walletAfter.freeSessionPasses, 1);
});

test('one pass, several bills: it pays the ticked one and the rest say nothing is left', () => {
  const bills = [bill(1, 11.25), bill(2, 13.83), bill(3, 6)];
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills, picks: ['r2'] });
  assert.deepEqual(plan.bills.map((b) => b.state), ['empty', 'picked', 'empty']);
  assert.equal(plan.walletAfter.freeSessionPasses, 0);
  assert.equal(plan.owedAfter, 17.25);
  assert.equal(plan.rows.get('r2')?.paidMethod, 'Free Session Pass');
  assert.equal(plan.rows.get('r2')?.paidStatus, 'paid');
});

test('more passes than bills: the spare ones stay in the wallet', () => {
  const bills = [bill(1, 11.25), bill(2, 13.83)];
  const picks = pickAll({ wallet: wallet(), update: { passDelta: 5 }, bills });
  assert.deepEqual(picks, ['r1', 'r2']);
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 5 }, bills, picks });
  assert.equal(plan.walletAfter.freeSessionPasses, 3);
  assert.equal(plan.owedAfter, 0);
});

test('ticking another bill never takes the pass from the one ticked first', () => {
  const bills = [bill(1, 11.25), bill(2, 13.83)];
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills, picks: ['r2', 'r1'] });
  assert.deepEqual(plan.uses.map((u) => u.rsvpId), ['r2']);
});

test('credit covers all, part or none of the ticked bills', () => {
  const bills = [bill(1, 11.25), bill(2, 13.83)];
  const all = planWalletChange({ wallet: wallet(), update: { creditDelta: 50 }, bills, picks: ['r1', 'r2'] });
  assert.equal(all.owedAfter, 0);
  assert.equal(all.walletAfter.creditBalance, 24.92);

  const part = planWalletChange({ wallet: wallet(), update: { creditDelta: 15 }, bills, picks: ['r1', 'r2'] });
  assert.equal(part.rows.get('r1')?.paidStatus, 'paid');
  assert.equal(part.rows.get('r2')?.paidStatus, 'unpaid');
  assert.equal(part.rows.get('r2')?.feeShare, 10.08);
  assert.equal(part.uses[1].expected.left, 10.08);
  assert.equal(part.walletAfter.creditBalance, 0);

  const none = planWalletChange({ wallet: wallet(), update: { creditDelta: 15 }, bills, picks: [] });
  assert.equal(none.walletAfter.creditBalance, 15);
  assert.equal(none.owedAfter, 25.08);
});

test('only what is being given is spent: credit never uses up a pass, a pass never spends credit', () => {
  const has = wallet({ creditBalance: 30, freeSessionPasses: 2 });
  const bills = [bill(1, 11.25)];
  const credit = planWalletChange({ wallet: has, update: { creditDelta: 10 }, bills, picks: ['r1'] });
  assert.equal(credit.rows.get('r1')?.walletPassApplied, false);
  assert.deepEqual(credit.walletAfter, wallet({ creditBalance: 28.75, freeSessionPasses: 2 }));
  const pass = planWalletChange({ wallet: has, update: { passDelta: 1 }, bills, picks: ['r1'] });
  assert.deepEqual(pass.walletAfter, wallet({ creditBalance: 30, freeSessionPasses: 2 }));
});

test('passes and credit given together: the pass goes first, credit pays the next bill', () => {
  const bills = [bill(1, 11.25), bill(2, 13.83)];
  const update = { passDelta: 1, creditDelta: 20 };
  const plan = planWalletChange({ wallet: wallet(), update, bills, picks: ['r1', 'r2'] });
  assert.equal(plan.uses[0].expected.pass, true);
  assert.equal(plan.uses[1].expected.credit, 13.83);
  assert.deepEqual(plan.walletAfter, wallet({ creditBalance: 6.17 }));
});

test('kept passes and credit can be used on an old bill later, without adding any', () => {
  const has = wallet({ freeSessionPasses: 1, creditBalance: 5 });
  assert.deepEqual(choiceForUpdate(has, {}), { pass: true, credit: true, waiver: false });
  const plan = planWalletChange({ wallet: has, update: {}, bills: [bill(1, 10)], picks: ['r1'] });
  assert.deepEqual(plan.walletAfter, wallet({ creditBalance: 5 }));
});

test('taking passes or credit away touches no bill and asks nothing', () => {
  const has = wallet({ creditBalance: 12, freeSessionPasses: 2 });
  for (const update of [{ passDelta: -1 }, { creditDelta: -12 }, { creditDelta: -5 }, { creditBalance: 0 }]) {
    const choice = choiceForUpdate(has, update);
    assert.equal(canPayBills(choice), false, JSON.stringify(update));
    const plan = planWalletChange({ wallet: has, update, bills: [bill(1, 10)], picks: ['r1'] });
    assert.equal(plan.uses.length, 0);
    assert.equal(plan.owedAfter, 10);
  }
  // Credit lowered while a pass is added: only the pass may pay
  assert.deepEqual(choiceForUpdate(has, { creditDelta: -2, passDelta: 1 }), { pass: true, credit: false, waiver: false });
});

test('removing a pass that was already used leaves the used one on its bill', () => {
  const used = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills: [bill(1, 10)], picks: ['r1'] });
  assert.equal(applyWalletUpdate(used.walletAfter, { passDelta: -1 }).freeSessionPasses, 0);
  assert.equal(used.rows.get('r1')?.walletPassApplied, true);
});

test('a guest’s share stays payable under a pass', () => {
  const plan = planWalletChange({
    wallet: wallet(), update: { passDelta: 1 }, bills: [bill(1, 20, { guestCount: 1 })], picks: ['r1'],
  });
  assert.equal(plan.uses[0].expected.left, 10);
  assert.equal(plan.owedAfter, 10);
  assert.equal(plan.rows.get('r1')?.paidStatus, 'unpaid');
});

test('part paid: credit pays only what is left, a pass shows the money to give back', () => {
  const open = partPaid(1, 11.25, 5.25);
  assert.equal(open.rsvp.feeShare, 6);
  const credit = planWalletChange({ wallet: wallet(), update: { creditDelta: 20 }, bills: [open], picks: ['r1'] });
  assert.equal(credit.walletAfter.creditBalance, 14);
  assert.equal(credit.uses[0].expected.refund, 0);
  assert.equal(getRsvpCashPaid(credit.rows.get('r1')!), 5.25);

  const pass = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills: [open], picks: ['r1'] });
  assert.equal(pass.uses[0].expected.refund, 5.25);
  assert.equal(getRsvpAdjustment(pass.rows.get('r1')!).kind, 'refund');
});

test('a part paid bill stored without its full share still adds up', () => {
  const { grossFeeShare: _unused, ...old } = row(1, 6, { cashPaidAmount: 5.25, paidMethod: 'Partial Paid' });
  const plan = planWalletChange({
    wallet: wallet(), update: { creditDelta: 20 }, bills: [{ rsvp: old, session: session(1) }], picks: ['r1'],
  });
  assert.equal(plan.uses[0].expected.credit, 6);
  assert.equal(plan.walletAfter.creditBalance, 14);
});

test('a pass on a bill that credit already met in part gives the credit back', () => {
  const open = bill(1, 6, { grossFeeShare: 11, walletCreditApplied: 5, paidMethod: 'Credit -$5.00' });
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills: [open], picks: ['r1'] });
  assert.equal(plan.uses[0].expected.creditMoved, -5);
  assert.deepEqual(plan.walletAfter, wallet({ creditBalance: 5 }));
});

test('a bill reported as paid is shown but cannot be ticked', () => {
  const reported = bill(1, 12.5, { paidStatus: 'pending_approval', paidMethod: 'Reported Paid' });
  const plan = planWalletChange({
    wallet: wallet(), update: { passDelta: 1 }, bills: [reported, bill(2, 8)], picks: ['r1'],
  });
  assert.deepEqual(plan.bills.map((b) => b.state), ['reported', 'available']);
  assert.equal(plan.uses.length, 0);
  assert.equal(plan.owedBefore, 8);
});

test('a bill whose amount was changed by the host uses the new amount', () => {
  const plan = planWalletChange({
    wallet: wallet(), update: { creditDelta: 20 },
    bills: [bill(1, 4, { grossFeeShare: 4, paidMethod: 'Adjusted' })], picks: ['r1'],
  });
  assert.equal(plan.walletAfter.creditBalance, 16);
});

test('VIP on: unpaid bills stay owed unless ticked, and nothing leaves the wallet', () => {
  const has = wallet({ freeSessionPasses: 1, creditBalance: 9 });
  const bills = [bill(1, 11.25), bill(2, 13.83)];
  const plan = planWalletChange({ wallet: has, update: { waiveAllFees: true }, bills, picks: ['r1'] });
  assert.equal(plan.uses[0].expected.waived, true);
  assert.equal(plan.owedAfter, 13.83);
  assert.deepEqual(plan.walletAfter, { ...has, waiveAllFees: true });
  // Later, the rest can still be waived
  assert.deepEqual(choiceForUpdate(plan.walletAfter, {}), { pass: false, credit: false, waiver: true });
});

test('VIP off: sessions waived before stay waived, on a recalculation too', () => {
  const vip = wallet({ waiveAllFees: true });
  const waived = recalculate(row(1, 0, { grossFeeShare: 0 }), vip, 12).updatedRsvp;
  assert.equal(waived.walletWaiverApplied, true);
  const off = applyWalletUpdate(vip, { waiveAllFees: false });
  assert.equal(canPayBills(choiceForUpdate(vip, { waiveAllFees: false })), false);
  const again = recalculate(waived, off, 14).updatedRsvp;
  assert.equal(again.walletWaiverApplied, true);
  assert.equal(again.feeShare, 0);
  assert.equal(again.grossFeeShare, 14);
});

test('recalculating or editing attendance never spends a kept pass or credit on an unpaid bill', () => {
  const kept = wallet({ freeSessionPasses: 1, creditBalance: 50 });
  const { updatedRsvp, updatedWallet } = recalculate(row(1, 10), kept, 12);
  assert.equal(updatedRsvp.feeShare, 12);
  assert.equal(updatedRsvp.paidStatus, 'unpaid');
  assert.deepEqual(updatedWallet, kept);
  // Part paid in money: the same
  const part = recalculate(partPaid(2, 11.25, 5.25).rsvp, kept, 11.25);
  assert.equal(part.updatedRsvp.feeShare, 6);
  assert.deepEqual(part.updatedWallet, kept);
});

test('a new bill still uses the wallet by itself when the split is finalized', () => {
  const fresh = row(1, 0, { grossFeeShare: 0 });
  const { updatedRsvp, updatedWallet } = recalculate(fresh, wallet({ freeSessionPasses: 1 }), 12);
  assert.equal(updatedRsvp.walletPassApplied, true);
  assert.equal(updatedWallet.freeSessionPasses, 0);
});

test('a bill credit paid in full takes a little more credit when the share goes up', () => {
  const paid = recalculate(row(1, 0, { grossFeeShare: 0 }), wallet({ creditBalance: 10 }), 8);
  const again = recalculate(paid.updatedRsvp, paid.updatedWallet, 9);
  assert.equal(again.updatedRsvp.paidStatus, 'paid');
  assert.equal(again.updatedWallet.creditBalance, 1);
});

test('two people at once: a bill that no longer matches what was shown is left alone', () => {
  const open = row(1, 11.25);
  const plan = planWalletChange({
    wallet: wallet(), update: { passDelta: 1 }, bills: [{ rsvp: open, session: session(1) }], picks: ['r1'],
  });
  const { expected } = plan.uses[0];
  const use = (serverRsvp: SessionRsvp, serverWallet: PlayerBenefitWallet) =>
    computeWalletBillUse({ serverRsvp, serverWallet, choice: plan.choice, expected });
  const saved = wallet({ freeSessionPasses: 1 });
  assert.equal(use(open, saved).rsvp.paidStatus, 'paid');

  const confirmed = computePartialOrFullCashPayment({ serverRsvp: open, serverWallet: saved }).rsvp;
  const waived = computeManualWaiver({ serverRsvp: open, serverWallet: saved }).rsvp;
  const refused: [string, SessionRsvp, PlayerBenefitWallet][] = [
    ['someone confirmed the money', confirmed, saved],
    ['someone waived it', waived, saved],
    ['the member reported it', { ...open, paidStatus: 'pending_approval' }, saved],
    ['part was paid', partPaid(1, 11.25, 5).rsvp, saved],
    ['the pass was taken away', open, wallet()],
    ['a second tap', use(open, saved).rsvp, use(open, saved).wallet],
  ];
  for (const [why, serverRsvp, serverWallet] of refused) {
    assert.throws(() => use(serverRsvp, serverWallet), { message: STALE_BILL_MESSAGE }, why);
  }
});

test('two people at once: both changes count, because only the difference is saved', () => {
  let server = wallet({ creditBalance: 10, freeSessionPasses: 1 });
  server = applyWalletUpdate(server, { creditDelta: 20 });
  server = applyWalletUpdate(server, { passDelta: 1 });
  server = applyWalletUpdate(server, { creditDelta: 20 });
  assert.deepEqual(server, wallet({ creditBalance: 50, freeSessionPasses: 2 }));
  // Clearing the $10 that was on screen leaves what somebody added in the meantime
  assert.equal(applyWalletUpdate(server, { creditDelta: -10 }).creditBalance, 40);
  // And no balance goes below zero
  assert.equal(applyWalletUpdate(wallet({ creditBalance: 3 }), { creditDelta: -10 }).creditBalance, 0);
});

test('taking a pass back: the bill is owed again and the pass is in the wallet', () => {
  const plan = planWalletChange({ wallet: wallet(), update: { passDelta: 1 }, bills: [bill(1, 11.25)], picks: ['r1'] });
  const back = computeWalletTakeBack({ serverRsvp: plan.rows.get('r1')!, serverWallet: plan.walletAfter });
  assert.equal(back.rsvp.paidStatus, 'unpaid');
  assert.equal(back.rsvp.feeShare, 11.25);
  assert.equal(back.rsvp.walletPassApplied, false);
  assert.deepEqual(back.wallet, wallet({ freeSessionPasses: 1 }));
  // It stays owed when the split is recalculated, and a second tap changes nothing
  assert.equal(recalculate(back.rsvp, back.wallet, 11.25).updatedRsvp.paidStatus, 'unpaid');
  assert.equal(hasWalletUse(back.rsvp), false);
  assert.throws(() => computeWalletTakeBack({ serverRsvp: back.rsvp, serverWallet: back.wallet }));
});

test('taking credit or a waiver back keeps the money that was paid', () => {
  const open = partPaid(1, 11.25, 5.25);
  const credit = planWalletChange({ wallet: wallet(), update: { creditDelta: 20 }, bills: [open], picks: ['r1'] });
  const back = computeWalletTakeBack({ serverRsvp: credit.rows.get('r1')!, serverWallet: credit.walletAfter });
  assert.equal(back.rsvp.feeShare, 6);
  assert.equal(getRsvpCashPaid(back.rsvp), 5.25);
  assert.equal(back.wallet.creditBalance, 20);

  const vip = planWalletChange({ wallet: wallet(), update: { waiveAllFees: true }, bills: [bill(2, 9)], picks: ['r2'] });
  const billed = computeWalletTakeBack({ serverRsvp: vip.rows.get('r2')!, serverWallet: vip.walletAfter });
  assert.equal(billed.rsvp.feeShare, 9);
  assert.equal(billed.wallet.waiveAllFees, true);
  // A waiver the host pressed by hand is not the wallet’s to take back
  assert.equal(hasWalletUse(computeManualWaiver({ serverRsvp: row(3, 9), serverWallet: wallet() }).rsvp), false);
});

test('only finalized bills of this member in this club are offered, oldest first', () => {
  const sessions = [
    session(3), session(1), session(2, { feeSplitFinalized: false }), session(4, { bookingStatus: 'in_play' }),
    session(5, { clubId: 'c2' }),
  ];
  const rsvps = [
    row(3, 5), row(1, 7), row(2, 9), row(4, 9), row(5, 9, { clubId: 'c2' }),
    { ...row(3, 5), id: 'other', playerId: 'p2' }, { ...row(1, 7), id: 'paid', paidStatus: 'paid' as const },
  ];
  const bills = listWalletBills({ playerId: 'p1', clubId: 'c1', sessions, rsvps });
  assert.deepEqual(bills.map((b) => b.rsvp.id), ['r1', 'r3']);
});
