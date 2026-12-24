import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Gift, Search, UserMinus } from 'lucide-react';
import type { Club, Player, PlayerBenefitWallet } from '../../types';
import { formatClubCurrency, getPlayerClubWallet } from '../../utils/badmintonLogic';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { StyledInput } from '../ui/FormControls';
import { listContainer, listItem } from '../ui/motion';
import { SectionHeader } from '../ui/PageHeader';
import { plural } from './clubFormat';

interface ClubMembersProps {
  club: Club;
  members: Player[];
  activePlayerId: string;
  walletsMap?: Record<string, PlayerBenefitWallet>;
  /** Set only for the club's own owner: balances are nobody else's business. */
  onEditWallet?: (player: Player) => void;
  onRemoveMember?: (player: Player) => void;
}

function perksText(wallet: PlayerBenefitWallet, club: Club): string | null {
  if (wallet.waiveAllFees) return 'VIP, plays free';
  const parts = [
    wallet.freeSessionPasses > 0 ? plural(wallet.freeSessionPasses, 'free pass', 'free passes') : '',
    wallet.creditBalance > 0 ? `${formatClubCurrency(wallet.creditBalance, club)} credit` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

export const ClubMembers: React.FC<ClubMembersProps> = ({
  club,
  members,
  activePlayerId,
  walletsMap,
  onEditWallet,
  onRemoveMember,
}) => {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.playerTag.toLowerCase().includes(q))
      .sort((a, b) => Number(b.id === club.clubOwnerPlayerId) - Number(a.id === club.clubOwnerPlayerId));
  }, [members, query, club.clubOwnerPlayerId]);

  return (
    <section aria-label="Members" className="surface p-4 sm:p-5">
      <SectionHeader title="Members" count={members.length} />
      {members.length > 7 && (
        <StyledInput
          containerClassName="mt-3"
          type="text"
          icon={<Search className="size-4" />}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Search members"
          aria-label="Search members"
        />
      )}
      {rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {members.length === 0 ? 'Nobody has joined yet. Send them the invite link.' : `No member matches “${query.trim()}”.`}
        </p>
      ) : (
        <motion.ul
          variants={listContainer}
          initial="hidden"
          animate="shown"
          className="mt-2 -mb-2 divide-y divide-slate-200/70 dark:divide-white/6"
        >
          {rows.map((member) => {
            const isOwner = member.id === club.clubOwnerPlayerId;
            const perks = onEditWallet ? perksText(getPlayerClubWallet(member, club.id, walletsMap), club) : null;
            const items: ActionMenuItem[] = [];
            if (onEditWallet) {
              items.push({ label: 'Credit and passes', icon: <Gift />, onSelect: () => onEditWallet(member) });
            }
            if (onRemoveMember && !isOwner) {
              items.push({
                label: 'Remove from club',
                icon: <UserMinus />,
                tone: 'danger',
                onSelect: () => onRemoveMember(member),
              });
            }
            return (
              <motion.li key={member.id} variants={listItem} className="min-h-15 py-2 flex items-center gap-3">
                <Avatar name={member.name} seed={member.id} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {member.name}
                    {member.id === activePlayerId && (
                      <span className="font-normal text-slate-500 dark:text-slate-400"> (you)</span>
                    )}
                  </p>
                  <p className="text-2xs text-slate-500 dark:text-slate-400 truncate">
                    {perks ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{perks}</span>
                    ) : (
                      member.playerTag
                    )}
                  </p>
                </div>
                {isOwner && <Badge tone="brand">Owner</Badge>}
                <ActionMenu label={`Actions for ${member.name}`} items={items} className="-mr-2" />
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </section>
  );
};
