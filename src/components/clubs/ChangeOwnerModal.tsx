import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import type { Club, Player } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { StyledInput } from '../ui/FormControls';
import { Modal } from '../ui/Modal';

interface ChangeOwnerModalProps {
  club: Club | null;
  clubs: Club[];
  players: Player[];
  onClose: () => void;
  /** Picking a player asks for confirmation; nothing changes yet. */
  onPick: (player: Player) => void;
}

/** Site admin: hand a club to another player. A player can own one club at most. */
export const ChangeOwnerModal: React.FC<ChangeOwnerModalProps> = ({ club, clubs, players, onClose, onPick }) => {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (club) setQuery('');
  }, [club?.id]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return players
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.playerTag.toLowerCase().includes(q))
      .map((player) => ({
        player,
        ownsOther: clubs.find((c) => c.id !== club?.id && c.clubOwnerPlayerId === player.id),
        isOwner: club?.clubOwnerPlayerId === player.id,
      }))
      .sort((a, b) => Number(Boolean(a.ownsOther)) - Number(Boolean(b.ownsOther)));
  }, [players, clubs, club, query]);

  return (
    <Modal
      isOpen={Boolean(club)}
      title="Change club owner"
      description="The owner runs the club’s sessions, settings and money. A player can own one club."
      onClose={onClose}
    >
      {players.length > 8 && (
        <StyledInput
          type="text"
          icon={<Search className="size-4" />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Search players"
          aria-label="Search players"
        />
      )}
      <ul className="-mx-2">
        {rows.map(({ player, ownsOther, isOwner }) => (
          <li key={player.id}>
            <button
              type="button"
              disabled={Boolean(ownsOther) || isOwner}
              onClick={() => onPick(player)}
              className="w-full min-h-14 px-2 py-2 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors enabled:hover:bg-slate-900/4 dark:enabled:hover:bg-white/5 disabled:cursor-default focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35"
            >
              <Avatar name={player.name} seed={player.id} className={ownsOther ? 'opacity-50' : ''} />
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-sm font-semibold truncate ${
                    ownsOther ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {player.name}
                </span>
                <span className="block text-2xs text-slate-500 dark:text-slate-400 truncate">
                  {ownsOther ? `Already owns ${ownsOther.name}` : player.playerTag}
                </span>
              </span>
              {isOwner ? (
                <Badge tone="brand">Owner now</Badge>
              ) : (
                !ownsOther && <ChevronRight className="size-5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
              )}
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="px-2 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No player matches “{query.trim()}”.
          </li>
        )}
      </ul>
    </Modal>
  );
};
