import React, { useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { BookingStatus, Club, PaymentTiming, Session } from '../../types';
import { getClubCurrencySymbol } from '../../utils/badmintonLogic';
import { countCourts, normalizeExtendableToCourts, suggestExpandedMaxPlayers } from '../../utils/courtAdvice';
import {
  describePaymentTiming,
  normalizePaymentTiming,
  PAYMENT_TIMING_OPTIONS,
} from '../../utils/paymentTiming';
import type { ActionResult } from '../../utils/walletLedger';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { FormAlertBanner, SegmentedControl, StyledInput, StyledTimePicker } from '../ui/FormControls';
import { collapse } from '../ui/motion';
import { NumberInput } from '../ui/NumberInput';

export interface SessionEdits {
  title: string;
  venue: string;
  courtNumbers: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  bookingStatus: BookingStatus;
  courtFee: number;
  maxPlayers: number;
  extendableToCourts?: number;
  paymentTiming?: PaymentTiming;
}

interface EditSessionFormProps {
  session: Session;
  club: Club;
  onClose: () => void;
  onSave: (edits: SessionEdits) => Promise<ActionResult>;
}

const EditSessionForm: React.FC<EditSessionFormProps & { titleId: string }> = ({
  session,
  club,
  titleId,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(session.title);
  const [venue, setVenue] = useState(session.venue);
  const [courts, setCourts] = useState(session.courtNumbers);
  const [date, setDate] = useState(session.sessionDate);
  const [startTime, setStartTime] = useState(session.startTime);
  const [endTime, setEndTime] = useState(session.endTime);
  const [status, setStatus] = useState<BookingStatus>(session.bookingStatus);
  const [courtFee, setCourtFee] = useState(session.courtFee);
  const [maxPlayers, setMaxPlayers] = useState(session.maxPlayers);
  const [extendTo, setExtendTo] = useState(normalizeExtendableToCourts(session.extendableToCourts));
  const [timing, setTiming] = useState<PaymentTiming>(normalizePaymentTiming(session.paymentTiming));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const locked = session.feeSplitFinalized;
  const bookedCourts = countCourts(courts) ?? 1;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!venue.trim()) return setError('Enter the venue.');
    if (!date) return setError('Pick a date.');
    setError(null);
    setSaving(true);
    try {
      const result = await onSave({
        title: title.trim() || 'Club Session',
        venue: venue.trim(),
        courtNumbers: courts.trim() || (status === 'pending' ? 'TBD' : 'Court 1'),
        sessionDate: date,
        startTime: startTime || '20:00',
        endTime: endTime || '22:00',
        bookingStatus: status,
        courtFee: Math.max(0, Number(courtFee) || 0),
        maxPlayers: Math.max(2, Math.min(64, Math.round(Number(maxPlayers) || 8))),
        extendableToCourts: status === 'booked' ? extendTo : 0,
        paymentTiming: timing,
      });
      if (result.ok) onClose();
      else setError(result.reason);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the session. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col min-h-0">
      <DialogHeader title="Edit session" titleId={titleId} description={session.title} onClose={onClose} />
      <DialogBody className="space-y-5">
        <FormAlertBanner message={error} variant="error" onDismiss={() => setError(null)} />

        <div className="grid gap-4 sm:grid-cols-2">
          <StyledInput label="Title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
          <StyledInput label="Venue" maxLength={120} value={venue} onChange={(e) => setVenue(e.target.value)} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-4 sm:gap-4">
          <StyledInput
            label="Date"
            type="date"
            containerClassName="col-span-2 sm:col-span-1"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <StyledTimePicker label="Start" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <StyledTimePicker label="End" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">Courts booked?</span>
            <div aria-disabled={locked} className={locked ? 'pointer-events-none opacity-60' : undefined}>
              <SegmentedControl
                fullWidth
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'booked' as const, label: 'Booked' },
                  { value: 'pending' as const, label: 'Not yet' },
                  // A session only becomes completed by finalizing its split; offering it
                  // earlier would silently save "in play" instead.
                  ...(locked || session.bookingStatus === 'completed'
                    ? [{ value: 'completed' as const, label: 'Completed' }]
                    : []),
                ]}
              />
            </div>
          </div>
          <StyledInput
            label="Court numbers"
            maxLength={60}
            placeholder="Courts 3 & 4"
            value={courts}
            onChange={(e) => setCourts(e.target.value)}
          />
        </div>

        <AnimatePresence initial={false}>
          {status === 'booked' && !locked && (
            <motion.div
              key="extend"
              variants={collapse}
              initial="closed"
              animate="open"
              exit="closed"
              className="overflow-hidden -mx-1 px-1 mb-0"
            >
              <div className="space-y-1.5 pb-4">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Can you add courts later?
                </span>
                <ChoiceChips
                  label="Courts you could extend to"
                  options={[0, 2, 3, 4, 5, 6]
                    .filter((n) => n === 0 || n > bookedCourts)
                    .map((n) => ({ value: n, label: n === 0 ? 'No' : `Up to ${n}` }))}
                  value={extendTo > bookedCourts ? extendTo : 0}
                  onChange={(target) => {
                    setExtendTo(target);
                    if (target > bookedCourts) {
                      const suggested = suggestExpandedMaxPlayers(bookedCourts, target, maxPlayers);
                      if (suggested > maxPlayers) setMaxPlayers(suggested);
                    }
                  }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-4">
          <NumberInput
            label="Court fee"
            prefixText={getClubCurrencySymbol(club)}
            min={0}
            step={1}
            value={courtFee}
            disabled={locked}
            onValue={(n) => setCourtFee(n)}
          />
          <NumberInput
            integer
            label="Most players"
            min={2}
            max={64}
            step={1}
            value={maxPlayers}
            onValue={(n) => setMaxPlayers(n)}
          />
          {locked && (
            <p className="col-span-2 text-2xs text-slate-600 dark:text-slate-400">
              The split is final, so the court fee and booking are locked. Reopen the split to change them.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">Collect payment</span>
          <SegmentedControl fullWidth value={timing} onChange={setTiming} options={PAYMENT_TIMING_OPTIONS} />
          <p className="text-2xs text-slate-600 dark:text-slate-400">{describePaymentTiming(timing)}</p>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={saving}>
          Save changes
        </Button>
      </DialogFooter>
    </form>
  );
};

/** Change a session's details. The form starts from the live session every time it opens. */
export const EditSessionDialog: React.FC<EditSessionFormProps & { open: boolean }> = ({ open, ...form }) => {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={form.onClose} labelledBy={titleId} size="lg">
      <EditSessionForm {...form} titleId={titleId} />
    </Dialog>
  );
};
