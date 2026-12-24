import React, { useId } from 'react';
import { ClubMark } from '../clubs/ClubMark';
import type { Club, Player } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StyledInput, StyledSelect } from '../ui/FormControls';
import { SectionHeader } from '../ui/PageHeader';

interface MemberDetailsProps {
  player: Player;
  clubs: Club[];
  joinedClubs: Club[];
  ownedClub: Club | null;
  /** Site admin only: name and club ownership. */
  edit?: {
    formId: string;
    name: string;
    nameError?: string;
    ownedClubId: string;
    onName: (name: string) => void;
    onOwnedClub: (clubId: string) => void;
    onSubmit: (e: React.FormEvent) => void;
  };
  canRemoveFrom: (club: Club) => boolean;
  onRemoveFrom: (club: Club) => void;
  /** Left out when this person cannot be deleted. */
  onDelete?: () => void;
}

/** Who this person is: name, the club they run, the clubs they play in. */
export const MemberDetails: React.FC<MemberDetailsProps> = ({
  player,
  clubs,
  joinedClubs,
  ownedClub,
  edit,
  canRemoveFrom,
  onRemoveFrom,
  onDelete,
}) => {
  const id = useId();
  return (
    <div className="space-y-6">
      {edit && (
        <form id={edit.formId} noValidate onSubmit={edit.onSubmit} className="space-y-4">
          <StyledInput
            id={`${id}-name`}
            label="Full name"
            type="text"
            maxLength={80}
            value={edit.name}
            error={edit.nameError}
            onChange={(e) => edit.onName(e.target.value)}
          />
          <StyledSelect
            id={`${id}-owner`}
            label="Runs a club"
            value={edit.ownedClubId}
            helperText={
              ownedClub
                ? 'To take this club away, make someone else its owner.'
                : 'Runs its sessions, settings and money.'
            }
            onChange={(e) => edit.onOwnedClub(e.target.value)}
          >
            <option value="NONE" disabled={Boolean(ownedClub)}>
              No club
            </option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.clubOwnerPlayerId !== player.id && c.clubOwnerName ? ` (now ${c.clubOwnerName})` : ''}
              </option>
            ))}
          </StyledSelect>
        </form>
      )}

      <section aria-label="Clubs">
        <SectionHeader as="h3" title="Clubs" count={joinedClubs.length} />
        {joinedClubs.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Not in a club yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200/70 dark:divide-white/6">
            {joinedClubs.map((club) => (
              <li key={club.id} className="min-h-15 py-2 flex items-center gap-3">
                <ClubMark club={club} size="sm" />
                <p className="min-w-0 flex-1 text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                  {club.name}
                </p>
                {club.clubOwnerPlayerId === player.id && <Badge tone="brand">Owner</Badge>}
                {canRemoveFrom(club) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove from ${club.name}`}
                    onClick={() => onRemoveFrom(club)}
                    className="-mr-2 text-rose-700! dark:text-rose-300!"
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {onDelete && (
        <div className="pt-4 border-t border-slate-200/70 dark:border-white/6 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-40 text-xs text-slate-600 dark:text-slate-400">
            Deleting an account can’t be undone.
          </p>
          <Button variant="destructive" size="sm" onClick={onDelete}>
            Delete account
          </Button>
        </div>
      )}
    </div>
  );
};
