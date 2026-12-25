import React from 'react';
import type { Player } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';

interface PersonCellProps {
  player: Player;
  isSelf?: boolean;
  isOwner?: boolean;
  /** Just edited: confirmed for a moment beside the name. */
  saved?: boolean;
  /** Second line. Defaults to the player's tag. */
  detail?: React.ReactNode;
}

/** Face, name and one line of context: how a person looks in every list here. */
export const PersonCell: React.FC<PersonCellProps> = ({ player, isSelf, isOwner, saved, detail }) => (
  <span className="min-w-0 flex-1 flex items-center gap-3 text-left">
    <Avatar name={player.name} seed={player.id} />
    <span className="min-w-0">
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
          {player.name}
          {isSelf && <span className="font-normal text-slate-500 dark:text-slate-400"> (you)</span>}
        </span>
        {isOwner && <Badge inLine tone="brand">Owner</Badge>}
        {saved && <Badge inLine tone="info">Saved</Badge>}
      </span>
      <span className="block text-2xs text-slate-500 dark:text-slate-400 truncate">{detail ?? player.playerTag}</span>
    </span>
  </span>
);
