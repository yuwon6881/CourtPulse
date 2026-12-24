import React, { useId } from 'react';
import type { Club } from '../../types';
import { CLUB_CURRENCY_OPTIONS } from '../../utils/badmintonLogic';
import { COMMON_CLUB_TIMEZONES } from '../../utils/clubTime';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { FormAlertBanner, StyledInput, StyledSelect } from '../ui/FormControls';
import { Modal } from '../ui/Modal';
import { SwitchRow } from './SwitchRow';
import type { ClubSettingsFormState, ClubSettingsSection } from './useClubSettingsForm';
import { VisibilityChoice } from './VisibilityChoice';

const COPY: Record<ClubSettingsSection, { title: string; description?: string }> = {
  about: { title: 'Name and description' },
  joining: { title: 'Who can join' },
  region: { title: 'Currency and time zone' },
  cancelling: {
    title: 'Cancelling and no-shows',
    description: 'Fees are a percentage of what the player would have paid.',
  },
  ownerFree: { title: 'Owner plays free' },
  matches: { title: 'Matches and standings' },
  payment: { title: 'Payment details', description: 'Members see this when they settle a session.' },
};

/** One settings row opened for editing. */
export const ClubSettingsEditor: React.FC<{ club: Club; settings: ClubSettingsFormState }> = ({ club, settings }) => {
  const { section, close, form, change, errors, saving, sentFromOther, save } = settings;
  const id = useId();
  const copy = section ? COPY[section] : { title: '' };
  const zones = COMMON_CLUB_TIMEZONES.includes(form.timezone)
    ? COMMON_CLUB_TIMEZONES
    : [form.timezone, ...COMMON_CLUB_TIMEZONES];
  const points = Number(form.targetPoints);

  return (
    <Modal
      isOpen={section !== null}
      title={copy.title}
      description={copy.description}
      onClose={close}
      onSubmit={save}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save changes
          </Button>
        </>
      }
    >
      {sentFromOther && (
        <FormAlertBanner
          variant="warning"
          message="Finish this first. The change you just made is kept and saves with it."
        />
      )}

      {section === 'about' && (
        <>
          <StyledInput
            id={`${id}-name`}
            label="Club name"
            type="text"
            value={form.name}
            error={errors.name}
            onChange={(e) => change({ name: e.target.value })}
          />
          <StyledInput
            id={`${id}-desc`}
            label="When and where you play"
            type="text"
            value={form.description}
            onChange={(e) => change({ description: e.target.value })}
          />
        </>
      )}

      {section === 'joining' && (
        <VisibilityChoice value={form.visibility} onChange={(visibility) => change({ visibility })} />
      )}

      {section === 'region' && (
        <>
          <StyledSelect
            id={`${id}-currency`}
            label="Currency"
            value={form.currency}
            helperText="Changing it relabels amounts; it does not convert them."
            onChange={(e) => change({ currency: e.target.value })}
          >
            {CLUB_CURRENCY_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </StyledSelect>
          <StyledSelect
            id={`${id}-zone`}
            label="Time zone"
            value={form.timezone}
            helperText="Cancel deadlines use this time zone for everyone."
            onChange={(e) => change({ timezone: e.target.value })}
          >
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replace(/_/g, ' ')}
              </option>
            ))}
          </StyledSelect>
        </>
      )}

      {section === 'cancelling' && (
        <>
          <FormAlertBanner variant="error" message={errors.lockCancelHours} />
          <StyledInput
            id={`${id}-free`}
            label="Free to cancel until"
            type="number"
            inputMode="numeric"
            min={0}
            max={168}
            value={form.freeCancelHours}
            error={errors.freeCancelHours}
            helperText="Hours before the start. After that the late fee applies."
            suffixText="h"
            onChange={(e) => change({ freeCancelHours: e.target.value })}
            className="font-mono no-spinner"
          />
          <div className="grid grid-cols-2 gap-3">
            <StyledInput
              id={`${id}-late`}
              label="Late cancel fee"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={form.lateCancelPct}
              error={errors.lateCancelPct}
              suffixText="%"
              onChange={(e) => change({ lateCancelPct: e.target.value })}
              className="font-mono no-spinner"
            />
            <StyledInput
              id={`${id}-noshow`}
              label="No-show fee"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={form.noShowPct}
              error={errors.noShowPct}
              suffixText="%"
              onChange={(e) => change({ noShowPct: e.target.value })}
              className="font-mono no-spinner"
            />
          </div>
        </>
      )}

      {section === 'ownerFree' && (
        <SwitchRow
          label={`${club.clubOwnerName || 'The owner'} plays free`}
          description="The cost is split among everyone else who played."
          checked={form.ownerPlaysFree}
          onChange={(ownerPlaysFree) => change({ ownerPlaysFree })}
        />
      )}

      {section === 'matches' && (
        <>
          <SwitchRow
            label="Match scores and standings"
            description={
              form.matchesEnabled
                ? 'Players log scores in a session and the club has a Standings page.'
                : 'Score logging and Standings are hidden. Sessions and fees work as usual.'
            }
            checked={form.matchesEnabled}
            onChange={(matchesEnabled) => change({ matchesEnabled })}
          />
          {form.matchesEnabled && (
            <div className="space-y-2">
              <StyledInput
                id={`${id}-points`}
                label="A game is usually played to"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={form.targetPoints}
                error={errors.targetPoints}
                helperText="Filled in for you when logging a match. Shorter games can still be logged."
                onChange={(e) => change({ targetPoints: e.target.value })}
                className="font-mono no-spinner"
              />
              <ChoiceChips
                fill
                label="Common winning scores"
                options={[11, 15, 21, 30].map((value) => ({ value, label: String(value) }))}
                value={points}
                onChange={(value) => change({ targetPoints: String(value) })}
              />
            </div>
          )}
        </>
      )}

      {section === 'payment' && (
        <>
          <FormAlertBanner variant="error" message={errors.payment} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StyledInput
              id={`${id}-recipient`}
              label="Pay to"
              type="text"
              value={form.recipientName}
              onChange={(e) => change({ recipientName: e.target.value })}
              placeholder="Alex Tan"
            />
            <StyledInput
              id={`${id}-phone`}
              label="PayNow number"
              type="tel"
              value={form.phoneNumber}
              onChange={(e) => change({ phoneNumber: e.target.value })}
              placeholder="+65 9123 4567"
              className="font-mono"
            />
            <StyledInput
              id={`${id}-bank`}
              label="Bank"
              type="text"
              value={form.bankName}
              onChange={(e) => change({ bankName: e.target.value })}
              placeholder="DBS Bank"
            />
            <StyledInput
              id={`${id}-account`}
              label="Bank account number"
              type="text"
              value={form.bankAccountNumber}
              onChange={(e) => change({ bankAccountNumber: e.target.value })}
              placeholder="018-902341-2"
              className="font-mono"
            />
            <StyledInput
              id={`${id}-note`}
              containerClassName="sm:col-span-2"
              label="What to write in the reference"
              type="text"
              value={form.paymentNotes}
              onChange={(e) => change({ paymentNotes: e.target.value })}
              placeholder="Your name and the session date"
            />
          </div>
        </>
      )}
    </Modal>
  );
};
