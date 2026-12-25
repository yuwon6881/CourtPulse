import React from 'react';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { buildPaymentReference } from '../../utils/sessionFlowHelpers';
import type { ClubDebtGroup } from './clubDebtGroups';
import { CopyAmount, CopyRow } from './CopyRow';

export const UnavailableClub: React.FC<{ group: ClubDebtGroup }> = ({ group }) => (
  <div>
    <p className="font-score text-[clamp(2.25rem,14vw,3.5rem)] leading-none text-slate-900 dark:text-white">
      {formatClubCurrency(group.totalAmount, group.club)}
    </p>
    <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 text-pretty">
      This club&apos;s payment details could not be loaded. Ask the organiser directly how to settle it.
    </p>
  </div>
);

/** The amount, who it goes to, and every detail a banking app asks for, one tap to copy each. */
export const PaymentInstructions: React.FC<{ group: ClubDebtGroup; playerName: string; hostView: boolean }> = ({
  group,
  playerName,
  hostView,
}) => {
  const { club, paymentDetails: pay } = group;
  // A host settles reported payments too; a player only pays what they have not reported yet.
  const amount = !hostView && group.unpaidAmount > 0 ? group.unpaidAmount : group.totalAmount;
  const reference = buildPaymentReference(
    playerName,
    group.debts.length === 1 ? group.debts[0].session.sessionDate : club.name
  );
  const phone = pay.phoneNumber?.trim();
  const bankName = pay.bankName?.trim();
  const bankAccount = pay.bankAccountNumber?.trim();

  return (
    <section className="space-y-4">
      <div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-1.5">
          {hostView ? (
            <>
              Owed to <span className="font-semibold text-slate-900 dark:text-white">{club.name}</span>
            </>
          ) : (
            <>
              {group.unpaidAmount > 0 ? 'To' : 'You paid'}{' '}
              <span className="font-semibold text-slate-900 dark:text-white">{pay.recipientName}</span> for{' '}
              {club.name}
            </>
          )}
        </p>
        <CopyAmount display={formatClubCurrency(amount, club)} value={amount.toFixed(2)} />
        {group.pendingAmount > 0 && group.unpaidAmount > 0 && (
          <p className="mt-2 text-xs font-semibold text-blue-700 dark:text-blue-300">
            {hostView
              ? `${formatClubCurrency(group.pendingAmount, club)} of it reported as paid`
              : `Another ${formatClubCurrency(group.pendingAmount, club)} is being confirmed`}
          </p>
        )}
      </div>

      <div className="inset-panel overflow-hidden divide-y divide-slate-200/80 dark:divide-white/7">
        {phone && <CopyRow label="PayNow or mobile" value={phone} />}
        {bankAccount ? (
          <CopyRow label={bankName || 'Bank account'} value={bankAccount} />
        ) : (
          bankName && <CopyRow label="Bank" value={bankName} />
        )}
        <CopyRow label="Reference" value={reference} />
      </div>

      {pay.paymentNotes ? (
        <p className="text-xs text-slate-600 dark:text-slate-400 text-pretty break-words">
          <span className="font-semibold text-slate-800 dark:text-slate-200">Note from the club:</span>{' '}
          {pay.paymentNotes}
        </p>
      ) : (
        !phone &&
        !bankName &&
        !bankAccount && (
          <p className="text-xs text-slate-600 dark:text-slate-400 text-pretty">
            {pay.recipientName} hasn&apos;t added a number or bank account. Ask how they&apos;d like to be paid.
          </p>
        )
      )}
    </section>
  );
};
