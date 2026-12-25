import React, { useId, useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  BookingStatus,
  CloneSessionOverrides,
  Club,
  ParsedQuickSession,
  PaymentTiming,
  Player,
  Session,
} from '../../types';
import {
  formatClubCurrency,
  getClubCurrencySymbol,
  getSessionDateDisplay,
  parseQuickSessionInput,
} from '../../utils/badmintonLogic';
import { resolveClubTimeZone } from '../../utils/clubTime';
import { countCourts, normalizeExtendableToCourts, suggestExpandedMaxPlayers } from '../../utils/courtAdvice';
import { describePaymentTiming, PAYMENT_TIMING_OPTIONS } from '../../utils/paymentTiming';
import { buildSessionDefaultsFromHistory, suggestCourtFeeFromHistory } from '../../utils/sessionDefaults';
import {
  buildCloneSessionDraft,
  computeEndTimeFromDuration,
  getDurationMinutes,
} from '../../utils/sessionFlowHelpers';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { SegmentedControl, StyledInput, StyledTimePicker } from '../ui/FormControls';
import { collapse } from '../ui/motion';
import { NumberInput } from '../ui/NumberInput';

const DURATIONS = [
  { value: 90, label: '1.5 h' },
  { value: 120, label: '2 h' },
  { value: 180, label: '3 h' },
];
const CAPACITIES = [6, 8, 12, 16].map((n) => ({ value: n, label: String(n) }));

type FieldErrors = Partial<
  Record<'venue' | 'courtNumbers' | 'sessionDate' | 'startTime' | 'endTime' | 'courtFee' | 'maxPlayers', string>
>;

function validate(draft: ParsedQuickSession, club: Club): FieldErrors {
  const errors: FieldErrors = {};
  if (!draft.venue.trim()) errors.venue = 'Enter the venue.';
  if (draft.bookingStatus !== 'pending' && !draft.courtNumbers.trim()) {
    errors.courtNumbers = 'Enter the courts, or mark it as not booked yet.';
  }
  if (!draft.sessionDate) errors.sessionDate = 'Pick a date.';
  if (!draft.startTime.trim()) errors.startTime = 'Enter a start time, like 20:00.';
  if (!draft.endTime.trim()) errors.endTime = 'Enter an end time, like 22:00.';
  if (Number.isNaN(draft.courtFee) || draft.courtFee < 0) {
    errors.courtFee = `The court fee must be ${formatClubCurrency(0, club)} or more.`;
  }
  if (Number.isNaN(draft.maxPlayers) || draft.maxPlayers < 2 || draft.maxPlayers > 64) {
    errors.maxPlayers = 'Enter between 2 and 64 players.';
  }
  return errors;
}

interface SessionFormProps {
  /** The club the session is created in. */
  club: Club;
  /** The session being repeated a week later; null when scheduling from scratch. */
  source: Session | null;
  sessions: Session[];
  activePlayer: Player | null;
  onClose: () => void;
  /** Both resolve to nothing when the session was not saved (already reported): the form stays open. */
  onCreateSession: (sessionData: Omit<Session, 'id' | 'ownerId'>) => Promise<Session | undefined>;
  onCloneNextWeekSession: (session: Session, overrides?: CloneSessionOverrides) => Promise<Session | undefined>;
  onPublished: (session: Session) => void;
}

const SessionForm: React.FC<SessionFormProps & { titleId: string }> = ({
  club,
  source,
  sessions,
  activePlayer,
  titleId,
  onClose,
  onCreateSession,
  onCloneNextWeekSession,
  onPublished,
}) => {
  const zone = resolveClubTimeZone(club.timezone);
  const historyDefaults = useMemo(
    () => buildSessionDefaultsFromHistory(sessions, club.id, undefined, zone),
    [sessions, club.id, zone]
  );
  const lastSession = useMemo(
    () =>
      sessions
        .filter((s) => s.clubId === club.id)
        .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))[0] ?? null,
    [sessions, club.id]
  );

  const feeSuggestionFor = (draft: ParsedQuickSession) =>
    suggestCourtFeeFromHistory(sessions, { clubId: club.id, ...draft });
  // Once the host types a fee, stop replacing it with the estimate from past sessions.
  const withSuggestedFee = (draft: ParsedQuickSession, touched: boolean): ParsedQuickSession => {
    if (touched || draft.courtFeeFromText) return draft;
    const suggestion = feeSuggestionFor(draft);
    return suggestion ? { ...draft, courtFee: suggestion.courtFee } : draft;
  };

  const [quickText, setQuickText] = useState('');
  const [feeTouched, setFeeTouched] = useState(Boolean(source));
  const [draft, setDraft] = useState<ParsedQuickSession>(() =>
    source
      ? buildCloneSessionDraft(source)
      : withSuggestedFee(parseQuickSessionInput('', historyDefaults ?? {}, new Date(), zone), false)
  );
  const [paymentTiming, setPaymentTiming] = useState<PaymentTiming>(() =>
    source ? buildCloneSessionDraft(source).paymentTiming : 'after'
  );
  const [extendTo, setExtendTo] = useState(() =>
    source ? normalizeExtendableToCourts(source.extendableToCourts) : 0
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const clearError = (...keys: (keyof FieldErrors)[]) =>
    setErrors((prev) => {
      if (!keys.some((k) => prev[k])) return prev;
      const next = { ...prev };
      keys.forEach((k) => delete next[k]);
      return next;
    });
  const update = (patch: Partial<ParsedQuickSession>) => {
    setDraft((prev) => withSuggestedFee({ ...prev, ...patch }, feeTouched));
    clearError(...(Object.keys(patch) as (keyof FieldErrors)[]));
  };

  const applyQuickText = (value: string) => {
    setQuickText(value);
    const next = parseQuickSessionInput(value, historyDefaults ?? {}, new Date(), zone);
    if (next.courtFeeFromText) setFeeTouched(false);
    setDraft((prev) =>
      feeTouched && !next.courtFeeFromText
        ? { ...next, courtFee: prev.courtFee }
        : withSuggestedFee(next, false)
    );
    setErrors({});
  };

  const copyLastSession = () => {
    if (!lastSession) return;
    const booked = lastSession.bookingStatus === 'booked';
    setFeeTouched(true);
    setErrors({});
    setDraft((prev) => ({
      ...prev,
      title: lastSession.title,
      venue: lastSession.venue,
      courtNumbers: booked ? lastSession.courtNumbers : prev.courtNumbers,
      startTime: lastSession.startTime,
      endTime: lastSession.endTime,
      courtFee: lastSession.courtFee,
      maxPlayers: lastSession.maxPlayers,
      bookingStatus: booked ? 'booked' : 'pending',
    }));
  };

  const pending = draft.bookingStatus === 'pending';
  const duration = getDurationMinutes(draft.startTime, draft.endTime);
  const suggestion = feeSuggestionFor(draft);
  const feeHint = !suggestion
    ? undefined
    : draft.courtFeeFromText || feeTouched
    ? `Usually ${formatClubCurrency(suggestion.courtFee, club)}`
    : `${suggestion.courts} ${suggestion.courts === 1 ? 'court' : 'courts'} for ${suggestion.hours} h`;
  const bookedCourts = countCourts(draft.courtNumbers) ?? 1;
  const sourceCourts = source?.courtNumbers && source.courtNumbers !== 'TBD' ? source.courtNumbers : null;
  const share = draft.courtFee > 0 && draft.maxPlayers > 0 ? draft.courtFee / draft.maxPlayers : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const found = validate(draft, club);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const common = {
      venue: draft.venue.trim() || club.name,
      courtNumbers: pending ? 'TBD' : draft.courtNumbers.trim() || 'Court 1',
      sessionDate: draft.sessionDate,
      startTime: draft.startTime,
      endTime: draft.endTime,
      bookingStatus: draft.bookingStatus,
      courtFee: draft.courtFee,
      maxPlayers: draft.maxPlayers,
      extendableToCourts: draft.bookingStatus === 'booked' ? extendTo : 0,
      paymentTiming,
    };
    setSubmitting(true);
    try {
      const created = source
        ? await onCloneNextWeekSession(source, { ...common, title: draft.title.trim() || source.title })
        : await onCreateSession({
            ...common,
            clubId: club.id,
            title: draft.title.trim() || 'Club Session',
            shuttlesUsed: 0,
            shuttleUnitCost: historyDefaults?.shuttleUnitCost ?? 0,
            shuttleFee: 0,
            organizerName: activePlayer?.name || 'Organizer',
            paymentInfo: club.paymentInfo,
            feeSplitFinalized: false,
          });
      if (created) onPublished(created);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col min-h-0">
      <DialogHeader
        title={source ? 'Repeat next week' : 'New session'}
        titleId={titleId}
        description={
          source
            ? `${club.name}, from ${getSessionDateDisplay(source.sessionDate).compactLabel}`
            : club.name
        }
        onClose={onClose}
      />
      <DialogBody className="space-y-5">
        {source ? (
          <p className="inset-panel px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
            This copy starts as not booked. Type the court numbers when you have them and it switches to booked.
          </p>
        ) : (
          <div className="inset-panel p-4 space-y-2">
            <StyledInput
              label="Describe it in one line"
              value={quickText}
              onChange={(e) => applyQuickText(e.target.value)}
              placeholder="Sat 7pm-9pm, $90 court, max 12"
              helperText="The fields below fill in as you type."
            />
            {lastSession && (
              <Button variant="ghost" size="sm" icon={<History />} onClick={copyLastSession} className="-ml-3">
                Copy the last session
              </Button>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <StyledInput
            label="Title"
            maxLength={80}
            placeholder="Thursday evening rotation"
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
          />
          <StyledInput
            label="Venue"
            maxLength={120}
            value={draft.venue}
            error={errors.venue}
            onChange={(e) => update({ venue: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-4 sm:gap-4">
          <StyledInput
            label="Date"
            type="date"
            containerClassName="col-span-2 sm:col-span-1"
            value={draft.sessionDate}
            error={errors.sessionDate}
            onChange={(e) => update({ sessionDate: e.target.value })}
          />
          <StyledTimePicker
            label="Start"
            value={draft.startTime}
            error={errors.startTime}
            onChange={(e) => {
              const startTime = e.target.value;
              update({ startTime, endTime: computeEndTimeFromDuration(startTime, duration || 120) });
            }}
          />
          <StyledTimePicker
            label="End"
            value={draft.endTime}
            error={errors.endTime}
            onChange={(e) => update({ endTime: e.target.value })}
          />
          <ChoiceChips
            label="Length of the session"
            className="col-span-2 sm:col-span-3 -mt-1.5 sm:-mt-1 sm:justify-end"
            options={DURATIONS}
            value={duration || null}
            onChange={(mins) => update({ endTime: computeEndTimeFromDuration(draft.startTime, mins) })}
          />
        </div>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">Courts booked?</span>
              <SegmentedControl
                fullWidth
                options={[
                  { value: 'booked', label: 'Booked' },
                  { value: 'pending', label: 'Not yet' },
                ]}
                value={pending ? 'pending' : 'booked'}
                onChange={(value) => {
                  const next = value as BookingStatus;
                  update({ bookingStatus: next, courtNumbers: next === 'pending' ? '' : draft.courtNumbers });
                  if (next === 'pending') setExtendTo(0);
                }}
              />
            </div>
            <div className="space-y-1">
              <StyledInput
                label="Court numbers"
                maxLength={60}
                placeholder={
                  pending ? 'Add them once booked' : sourceCourts ? `Like ${sourceCourts}` : 'Like Courts 1 & 2'
                }
                value={pending ? '' : draft.courtNumbers}
                error={pending ? undefined : errors.courtNumbers}
                onChange={(e) => {
                  const courtNumbers = e.target.value;
                  update({
                    courtNumbers,
                    ...(courtNumbers.trim() && pending ? { bookingStatus: 'booked' as BookingStatus } : {}),
                  });
                }}
              />
              {sourceCourts && draft.courtNumbers.trim() !== sourceCourts && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-3"
                  onClick={() => update({ bookingStatus: 'booked', courtNumbers: sourceCourts })}
                >
                  Use {sourceCourts} again
                </Button>
              )}
            </div>
          </div>

          <AnimatePresence initial={false}>
            {!pending && (
              <motion.div
                key="extend"
                variants={collapse}
                initial="closed"
                animate="open"
                exit="closed"
                className="overflow-hidden -mx-1 px-1 -mt-4"
              >
                <div className="space-y-1.5 pt-4">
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
                        const suggested = suggestExpandedMaxPlayers(bookedCourts, target, draft.maxPlayers);
                        if (suggested > draft.maxPlayers) update({ maxPlayers: suggested });
                      }
                    }}
                  />
                  {extendTo > bookedCourts && (
                    <p className="text-2xs text-slate-600 dark:text-slate-400">
                      Players can keep joining, up to {draft.maxPlayers}, so you can book more courts as it fills.
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-4">
          <NumberInput
            label="Court fee"
            prefixText={getClubCurrencySymbol(club)}
            min={0}
            value={draft.courtFee}
            error={errors.courtFee}
            helperText={feeHint}
            onValue={(n) => {
              setFeeTouched(true);
              setDraft({ ...draft, courtFee: n });
              clearError('courtFee');
            }}
          />
          <div className="space-y-1.5">
            <NumberInput
              integer
              label="Most players"
              min={2}
              max={64}
              value={draft.maxPlayers}
              error={errors.maxPlayers}
              onValue={(n) => update({ maxPlayers: n })}
            />
            <ChoiceChips
              label="Common group sizes"
              fill
              options={CAPACITIES}
              value={draft.maxPlayers}
              onChange={(maxPlayers) => update({ maxPlayers })}
              className="[&>button]:px-1"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">Collect payment</span>
          <SegmentedControl
            fullWidth
            value={paymentTiming}
            onChange={setPaymentTiming}
            options={PAYMENT_TIMING_OPTIONS}
          />
          <p className="text-2xs text-slate-600 dark:text-slate-400">{describePaymentTiming(paymentTiming)}</p>
        </div>
      </DialogBody>
      <DialogFooter>
        <p className="text-xs text-slate-600 dark:text-slate-400 mr-auto max-sm:w-full">
          {share > 0 ? (
            <>
              About{' '}
              <span className="font-semibold font-mono text-slate-900 dark:text-white">
                {formatClubCurrency(share, club)}
              </span>{' '}
              each with all {draft.maxPlayers} in
            </>
          ) : (
            'No court fee set yet'
          )}
        </p>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {source ? 'Create copy' : 'Publish session'}
        </Button>
      </DialogFooter>
    </form>
  );
};

/** Schedule a session, or repeat an existing one a week later. The form starts fresh on every open. */
export const SessionFormDialog: React.FC<SessionFormProps & { open: boolean }> = ({ open, ...form }) => {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={form.onClose} labelledBy={titleId} size="lg">
      <SessionForm {...form} titleId={titleId} />
    </Dialog>
  );
};
