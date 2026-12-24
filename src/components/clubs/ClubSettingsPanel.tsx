import React from 'react';
import { motion } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import type { Club, ClubVisibility } from '../../types';
import { resolveClubTimeZone } from '../../utils/clubTime';
import { isClubMatchHistoryAndStandingsEnabled } from '../../utils/sessionFlowHelpers';
import { Button } from '../ui/Button';
import { listContainer, listItem } from '../ui/motion';
import { ClubSettingsEditor } from './ClubSettingsEditor';
import { SettingsGroup, SettingsRow } from './SettingsRows';
import {
  clubPayment,
  currencyText,
  freeCancelText,
  joiningText,
  lateCancelText,
  noShowText,
  plural,
  timeZoneText,
} from './clubFormat';
import { useClubSettingsForm, type ClubSettingsSection, type ClubSettingsUpdates } from './useClubSettingsForm';

interface ClubSettingsPanelProps {
  club: Club;
  canManage: boolean;
  inviteUrl: string;
  inviteCopied: boolean;
  onCopyInvite: () => void;
  onPreviewJoinScreen?: () => void;
  onUpdateClubSettings: (clubId: string, updates: ClubSettingsUpdates) => Promise<boolean | void>;
  onUpdateClubVisibility: (clubId: string, visibility: ClubVisibility) => void;
  onSaved: () => void;
  /** An editor is opening: clear anything that would sit on top of it. */
  onEdit?: () => void;
  /** Site admin only. */
  onChangeOwner?: () => void;
  onDeleteClub?: () => void;
}

/** A club's settings as a list of what is true now. Tapping a row edits it. */
export const ClubSettingsPanel: React.FC<ClubSettingsPanelProps> = ({
  club,
  canManage,
  inviteUrl,
  inviteCopied,
  onCopyInvite,
  onPreviewJoinScreen,
  onUpdateClubSettings,
  onUpdateClubVisibility,
  onSaved,
  onEdit,
  onChangeOwner,
  onDeleteClub,
}) => {
  const settings = useClubSettingsForm({ club, canManage, onUpdateClubSettings, onUpdateClubVisibility, onSaved });
  const open = (section: ClubSettingsSection) => {
    onEdit?.();
    settings.open(section);
  };
  const payment = clubPayment(club);
  const bank = [payment.bankName, payment.bankAccountNumber].filter(Boolean).join(' ');
  const canBePaid = Boolean(payment.phoneNumber || payment.bankAccountNumber);
  const payTo = [payment.recipientName, payment.phoneNumber && `PayNow ${payment.phoneNumber}`, bank].filter(Boolean);
  const matchesOn = isClubMatchHistoryAndStandingsEnabled(club);
  const ownerName = club.clubOwnerName || 'The owner';

  return (
    <>
      <motion.div
        variants={listContainer}
        initial="hidden"
        animate="shown"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start"
      >
        <div className="space-y-6">
          <motion.div variants={listItem}>
            <SettingsGroup title="Club">
              <SettingsRow
                label="Name and description"
                value={
                  <>
                    <span className="block text-slate-800 dark:text-slate-200">{club.name}</span>
                    {club.description}
                  </>
                }
                onClick={() => open('about')}
              />
              <SettingsRow label="Who can join" value={joiningText(club)} onClick={() => open('joining')} />
              <SettingsRow
                label="Currency and time zone"
                value={`${currencyText(club)}, ${timeZoneText(resolveClubTimeZone(club.timezone))}`}
                onClick={() => open('region')}
              />
            </SettingsGroup>
          </motion.div>

          <motion.div variants={listItem}>
            <SettingsGroup title="Invite players">
              <div className="p-4 sm:px-5 space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {club.visibility === 'private'
                    ? 'Anyone with this link can ask to join.'
                    : 'Anyone with this link can join straight away.'}
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={inviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label="Club invite link"
                    className="inset-panel flex-1 min-w-0 h-11 sm:h-10 px-3.5 text-[1rem] sm:text-xs text-slate-700 dark:text-slate-200 text-ellipsis focus:outline-none focus:ring-3 focus:ring-emerald-500/20"
                  />
                  <Button variant="tonal" icon={inviteCopied ? <Check /> : <Copy />} onClick={onCopyInvite}>
                    {inviteCopied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
              {onPreviewJoinScreen && (
                <SettingsRow
                  label="See what they see"
                  value="Open the join screen a player gets from your link"
                  onClick={onPreviewJoinScreen}
                />
              )}
            </SettingsGroup>
          </motion.div>

          <motion.div variants={listItem}>
            <SettingsGroup title="Matches">
              <SettingsRow
                label="Match scores and standings"
                value={matchesOn ? 'On' : 'Off. Score logging and Standings are hidden'}
                onClick={() => open('matches')}
              />
              {matchesOn && (
                <SettingsRow
                  label="Games are played to"
                  value={plural(club.defaultMatchTargetPoints ?? 21, 'point')}
                  onClick={() => open('matches')}
                />
              )}
            </SettingsGroup>
          </motion.div>
        </div>

        <div className="space-y-6">
          <motion.div variants={listItem}>
            <SettingsGroup title="Cancelling and fees">
              <SettingsRow label="Free to cancel" value={freeCancelText(club)} onClick={() => open('cancelling')} />
              <SettingsRow label="Late cancel fee" value={lateCancelText(club)} onClick={() => open('cancelling')} />
              <SettingsRow label="No-show fee" value={noShowText(club)} onClick={() => open('cancelling')} />
              <SettingsRow
                label="Owner plays free"
                value={
                  club.excludeOwnerFromBilling
                    ? `On. ${ownerName} pays nothing and the rest split the cost`
                    : `Off. ${ownerName} pays a share like everyone else`
                }
                onClick={() => open('ownerFree')}
              />
            </SettingsGroup>
          </motion.div>

          <motion.div variants={listItem}>
            <SettingsGroup title="Getting paid">
              <SettingsRow
                label="Payment details"
                attention={!canBePaid}
                value={
                  !canBePaid
                    ? 'Not set. Members can’t see how to pay you yet'
                    : payTo.map((line) => (
                        <span key={line} className="block font-mono">
                          {line}
                        </span>
                      ))
                }
                onClick={() => open('payment')}
              />
              {canBePaid && payment.paymentNotes && (
                <SettingsRow label="Payment reference" value={payment.paymentNotes} onClick={() => open('payment')} />
              )}
            </SettingsGroup>
          </motion.div>

          {(onChangeOwner || onDeleteClub) && (
            <motion.div variants={listItem}>
              <SettingsGroup title="Site admin">
                {onChangeOwner && (
                  <SettingsRow
                    label="Club owner"
                    attention={!club.clubOwnerPlayerId}
                    value={club.clubOwnerPlayerId ? club.clubOwnerName || 'Club owner' : 'No owner assigned'}
                    onClick={onChangeOwner}
                  />
                )}
                {onDeleteClub && (
                  <SettingsRow
                    tone="danger"
                    label="Delete club"
                    value="Removes its sessions, sign-ups and settings for good"
                    onClick={onDeleteClub}
                  />
                )}
              </SettingsGroup>
            </motion.div>
          )}
        </div>
      </motion.div>
      <ClubSettingsEditor club={club} settings={settings} />
    </>
  );
};
