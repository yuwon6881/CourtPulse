import React, { useMemo, useState } from 'react';
import { Check, Minus, Plus, Search, UserPlus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Player, RankedPlayer, Session, SessionRsvp } from '../types';
import { getSessionDateDisplay, getSessionGoingHeadcount, hasPlayerJoinedClub } from '../utils/badmintonLogic';
import { Avatar } from './ui/Avatar';
import { Badge } from './ui/Badge';
import { Button, IconButton } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { FormAlertBanner, StyledInput } from './ui/FormControls';
import { Modal } from './ui/Modal';
import { collapse } from './ui/motion';
import { SlotMeter } from './ui/SlotMeter';

export interface AddPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: Session;
  players: Player[];
  sessionRsvps: SessionRsvp[];
  rankedPlayers?: (Player | RankedPlayer)[];
  onAddPlayer: (
    player: Player,
    guestCount: number,
    allowCapacityOverride?: boolean
  ) => Promise<{ ok: boolean; reason?: string }>;
}

const MAX_GUESTS = 4;

export const AddPlayerModal: React.FC<AddPlayerModalProps> = ({
  isOpen,
  onClose,
  session,
  players,
  sessionRsvps,
  rankedPlayers,
  onAddPlayer,
}) => {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [guests, setGuests] = useState(0);
  const [allowOver, setAllowOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const members = useMemo(
    () => players.filter((p) => hasPlayerJoinedClub(p, session.clubId)),
    [players, session.clubId]
  );
  const rsvpByPlayer = useMemo(() => new Map(sessionRsvps.map((r) => [r.playerId, r])), [sessionRsvps]);
  const tierByPlayer = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of rankedPlayers ?? []) {
      if ('tier' in p && typeof p.tier === 'string') map.set(p.id, p.tier);
    }
    return map;
  }, [rankedPlayers]);

  // People you can still add come first; those already in are only there to answer "are they in?".
  const found = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matching = q
      ? members.filter((p) => p.name.toLowerCase().includes(q) || p.playerTag.toLowerCase().includes(q))
      : members;
    const isIn = (p: Player) => (rsvpByPlayer.get(p.id)?.status === 'going' ? 1 : 0);
    return [...matching].sort((a, b) => isIn(a) - isIn(b) || a.name.localeCompare(b.name));
  }, [members, search, rsvpByPlayer]);

  const selected = members.find((p) => p.id === selectedId) ?? null;
  const selectedRsvp = selected ? rsvpByPlayer.get(selected.id) : undefined;
  const alreadyIn = selectedRsvp?.status === 'going';
  const cancelled = selectedRsvp?.status === 'out' || selectedRsvp?.status === 'late_out';

  const headcount = useMemo(() => getSessionGoingHeadcount(sessionRsvps), [sessionRsvps]);
  const spotsLeft = Math.max(0, session.maxPlayers - headcount);
  const party = selected ? 1 + guests : 0;
  const over = Math.max(0, headcount + party - session.maxPlayers);
  const isOver = selected !== null && over > 0;

  const close = () => {
    if (submitting) return;
    setSearch('');
    setSelectedId(null);
    setGuests(0);
    setAllowOver(false);
    setError(null);
    onClose();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || submitting) return;
    if (alreadyIn) {
      setError(`${selected.name} is already in this session.`);
      return;
    }
    if (isOver && !allowOver) {
      setError('This session is full. Tick the box to go over the limit.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const result = await onAddPlayer(selected, guests, allowOver);
      if (result.ok) {
        setSearch('');
        setSelectedId(null);
        setGuests(0);
        setAllowOver(false);
        onClose();
      } else {
        setError(result.reason || 'Could not add the player. Try again.');
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not add the player. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Add a player"
      description={`${session.title}, ${getSessionDateDisplay(session.sessionDate).compactLabel}`}
      icon={<UserPlus />}
      onClose={close}
      onSubmit={submit}
      footer={
        <>
          <Button disabled={submitting} onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={!selected || alreadyIn || (isOver && !allowOver)}
          >
            {selected ? `Add ${selected.name.split(' ')[0]}${guests > 0 ? ` +${guests}` : ''}` : 'Add player'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormAlertBanner message={error} onDismiss={() => setError(null)} />

        <div>
          <p className="mb-2 flex items-baseline justify-between gap-3 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {headcount}/{session.maxPlayers}
              </span>{' '}
              going
            </span>
            <span
              className={`font-semibold ${
                spotsLeft === 0 ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {spotsLeft === 0 ? 'Full' : `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`}
            </span>
          </p>
          <SlotMeter filled={headcount} total={session.maxPlayers} />
        </div>

        <StyledInput
          id="member-search-input"
          aria-label="Find a club member"
          icon={<Search className="size-4" />}
          placeholder="Find a member by name or tag"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
          disabled={submitting}
        />

        {found.length === 0 ? (
          <EmptyState icon={<Search />} title={search ? 'Nobody found' : 'No members yet'}>
            {search ? `No club member matches “${search.trim()}”.` : 'Invite people to the club first.'}
          </EmptyState>
        ) : (
          <ul
            aria-label="Club members"
            className="inset-panel max-h-64 overflow-y-auto overscroll-contain divide-y divide-slate-200/70 dark:divide-white/6"
          >
            {found.map((member) => {
              const status = rsvpByPlayer.get(member.id)?.status;
              const isIn = status === 'going';
              const isSelected = selectedId === member.id;
              const tier = tierByPlayer.get(member.id);
              return (
                <li key={member.id}>
                  <button
                    type="button"
                    disabled={isIn || submitting}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedId(isSelected ? null : member.id);
                      setGuests(0);
                      setAllowOver(false);
                      setError(null);
                    }}
                    className={`w-full min-h-14 px-3.5 py-2 flex items-center gap-3 text-left transition-colors ${
                      isIn
                        ? 'cursor-default'
                        : isSelected
                        ? 'bg-emerald-100/70 dark:bg-emerald-400/12 cursor-pointer'
                        : 'hover:bg-slate-900/4 dark:hover:bg-white/5 cursor-pointer'
                    }`}
                  >
                    <Avatar name={member.name} seed={member.id} size="sm" className={isIn ? 'opacity-55' : ''} />
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-sm font-semibold truncate ${
                          isIn ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {member.name}
                      </span>
                      <span className="block text-2xs text-slate-600 dark:text-slate-400 truncate">
                        <span className="font-mono">{member.playerTag}</span>
                        {tier && `, tier ${tier}`}
                      </span>
                    </span>
                    {isIn ? (
                      <Badge tone="brand">Going</Badge>
                    ) : status === 'out' || status === 'late_out' ? (
                      <Badge>{status === 'late_out' ? 'Left late' : 'Not coming'}</Badge>
                    ) : null}
                    {!isIn && (
                      <span
                        aria-hidden="true"
                        className={`size-5 rounded-full flex items-center justify-center shrink-0 transition-colors [&_svg]:size-3.5 ${
                          isSelected
                            ? 'bg-emerald-600 text-white'
                            : 'ring-1 ring-inset ring-slate-400/70 dark:ring-white/25'
                        }`}
                      >
                        {isSelected && <Check strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <AnimatePresence initial={false}>
          {selected && !alreadyIn && (
            <motion.div
              key="party"
              variants={collapse}
              initial="closed"
              animate="open"
              exit="closed"
              className="overflow-hidden"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">Guests</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 text-pretty">
                      {guests > 0
                        ? `${selected.name} pays for ${party} spots.${guests >= MAX_GUESTS ? ` ${MAX_GUESTS} guests is the most.` : ''}`
                        : `Anyone ${selected.name.split(' ')[0]} brings along.`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <IconButton
                      label="One guest fewer"
                      disabled={guests <= 0 || submitting}
                      onClick={() => setGuests((n) => Math.max(0, n - 1))}
                    >
                      <Minus />
                    </IconButton>
                    <span
                      aria-live="polite"
                      className="w-7 text-center font-mono text-base font-semibold text-slate-900 dark:text-white"
                    >
                      {guests}
                    </span>
                    <IconButton
                      label="One guest more"
                      disabled={guests >= MAX_GUESTS || submitting}
                      onClick={() => setGuests((n) => Math.min(MAX_GUESTS, n + 1))}
                    >
                      <Plus />
                    </IconButton>
                  </div>
                </div>

                {cancelled && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 text-pretty">
                    {selected.name} left this session earlier. Adding them gives the spot back and marks them present.
                  </p>
                )}

                {isOver && (
                  <label className="flex items-start gap-2.5 rounded-xl bg-amber-100/80 dark:bg-amber-400/10 px-3.5 py-3 text-xs font-medium text-amber-950 dark:text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOver}
                      disabled={submitting}
                      onChange={(e) => setAllowOver(e.target.checked)}
                      className="mt-px size-4 accent-emerald-600 shrink-0"
                    />
                    <span>
                      Go over the limit. This makes {headcount + party} players for {session.maxPlayers} spots.
                    </span>
                  </label>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  );
};
