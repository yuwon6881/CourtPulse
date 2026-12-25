import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2 } from 'lucide-react';
import type { Club, ClubPaymentDetails, Session, SessionRsvp } from '../../types';
import {
  buildGroupChatSnippet,
  buildShareableClubAndSessionUrl,
  formatClubCurrency,
} from '../../utils/badmintonLogic';
import { buildSessionSettlementSnippet } from '../../utils/sessionQoLHelpers';
import {
  copyTextReliable,
  createOrReuseShortInviteUrl,
  getCachedShortInviteUrl,
} from '../../utils/shortInvite';
import { Button } from '../ui/Button';
import { SegmentedControl, StyledInput } from '../ui/FormControls';
import { Modal } from '../ui/Modal';

type ShareTab = 'invite' | 'settlement';

interface ShareSessionProps {
  session: Session;
  club: Club;
  rsvps: SessionRsvp[];
  paymentDetails: ClubPaymentDetails;
  /** Hosts of a finalized session can also share who still owes what. */
  canShareSplit: boolean;
}

const ShareBody: React.FC<
  ShareSessionProps & { tab: ShareTab; onTab: (tab: ShareTab) => void; copied: 'link' | 'text' | null; url: string; texts: { tab: ShareTab; text: string }[]; onCopyLink: () => void }
> = ({ canShareSplit, tab, onTab, copied, url, texts, onCopyLink }) => (
  <>
    {canShareSplit && (
      <SegmentedControl
        fullWidth
        options={[
          { value: 'settlement', label: 'Split and payment' },
          { value: 'invite', label: 'Invite' },
        ]}
        value={tab}
        onChange={onTab}
      />
    )}
    <div className="flex items-end gap-2">
      <StyledInput
        label="Link"
        type="text"
        readOnly
        icon={<Link2 className="size-4" />}
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        containerClassName="flex-1 min-w-0"
      />
      <Button icon={copied === 'link' ? <Check /> : <Copy />} onClick={onCopyLink} className="shrink-0">
        {copied === 'link' ? 'Copied' : 'Copy'}
      </Button>
    </div>
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Message for your group chat</p>
      {/* Both messages share one spot, so the tabs above stay put when a longer or shorter one shows. */}
      <div className="inset-panel px-4 py-3 grid">
        {texts.map(({ tab: of, text }) => (
          <p
            key={of}
            aria-hidden={of !== tab || undefined}
            className={`[grid-area:1/1] text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words transition-opacity duration-200 ${
              of === tab ? '' : 'opacity-0 pointer-events-none select-none'
            }`}
          >
            {text}
          </p>
        ))}
      </div>
    </div>
  </>
);

/** Share the session: a link, and a ready-made message to paste in the group chat. */
export const ShareSessionDialog: React.FC<ShareSessionProps & { open: boolean; onClose: () => void }> = ({
  open,
  onClose,
  ...props
}) => {
  const { session, club, rsvps, paymentDetails, canShareSplit } = props;
  const [tab, setTab] = useState<ShareTab>('invite');
  const [copied, setCopied] = useState<'link' | 'text' | null>(null);
  const [shortUrl, setShortUrl] = useState<string | null>(() => getCachedShortInviteUrl(club.id, session.id));

  useEffect(() => {
    setShortUrl(getCachedShortInviteUrl(club.id, session.id));
  }, [club.id, session.id]);

  useEffect(() => {
    if (!open) return;
    setTab(canShareSplit ? 'settlement' : 'invite');
    setCopied(null);
    let cancelled = false;
    void createOrReuseShortInviteUrl({ clubId: club.id, session, club }).then((resolved) => {
      if (!cancelled) setShortUrl(resolved);
    });
    return () => {
      cancelled = true;
    };
    // Reopened, or the invite's own details changed while it is open.
  }, [
    open,
    canShareSplit,
    club.id,
    club.name,
    club.currency,
    club.freeCancelHours,
    club.lockCancelHours,
    club.lateCancelFeePercent,
    club.noShowFeePercent,
    session.id,
    session.title,
    session.venue,
    session.courtNumbers,
    session.sessionDate,
    session.startTime,
    session.endTime,
    session.bookingStatus,
    session.courtFee,
    session.maxPlayers,
    session.organizerName,
  ]);

  const url = shortUrl || buildShareableClubAndSessionUrl(club.id, session, club);
  const shownTab: ShareTab = canShareSplit ? tab : 'invite';
  const messageOf = (of: ShareTab, link: string) =>
    of === 'settlement'
      ? buildSessionSettlementSnippet({
          club,
          session,
          rsvps,
          paymentDetails,
          shareUrl: link,
          formatCurrency: (n) => formatClubCurrency(n, club),
        })
      : buildGroupChatSnippet(club, session, rsvps, link);
  const messageFor = (link: string) => messageOf(shownTab, link);

  // Pass the pending text straight to the clipboard: awaiting it first would lose the tap that allows copying.
  const withShortUrl = (build: (link: string) => string) =>
    shortUrl
      ? build(shortUrl)
      : createOrReuseShortInviteUrl({ clubId: club.id, session, club }).then((resolved) => {
          setShortUrl(resolved);
          return build(resolved);
        });
  const copy = async (what: 'link' | 'text') => {
    const ok = await copyTextReliable(withShortUrl(what === 'link' ? (link) => link : messageFor));
    if (!ok) return;
    setCopied(what);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={canShareSplit ? 'Share session' : 'Invite players'}
      description={session.title}
      footer={
        <Button
          variant="primary"
          icon={copied === 'text' ? <Check /> : <Copy />}
          onClick={() => void copy('text')}
        >
          {copied === 'text' ? 'Message copied' : 'Copy message'}
        </Button>
      }
    >
      <ShareBody
        {...props}
        tab={shownTab}
        onTab={(next) => {
          setTab(next);
          setCopied(null);
        }}
        copied={copied}
        url={url}
        texts={(canShareSplit ? (['settlement', 'invite'] as const) : (['invite'] as const)).map((of) => ({
          tab: of,
          text: messageOf(of, url),
        }))}
        onCopyLink={() => void copy('link')}
      />
    </Modal>
  );
};
