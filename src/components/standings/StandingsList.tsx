import React from 'react';
import { motion } from 'motion/react';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { SPRING, listContainer, listItem } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';
import { FormPips } from '../profile/FormPips';
import { signed } from '../profile/profileFormat';
import { MAX_ANIMATED_ROWS, type StandingsRow } from './standingsTypes';

interface StandingsRowsProps {
  rows: StandingsRow[];
  viewerId?: string;
  /** Changes when the order may change, so rows are measured only then. */
  orderKey: string;
  /** False while nobody has played: everyone is level, so a place would mean nothing. */
  ranked: boolean;
  onSelect: (playerId: string) => void;
}

/** Ranked rows for phones. */
export const StandingsList: React.FC<StandingsRowsProps> = ({ rows, viewerId, orderKey, ranked, onSelect }) => (
  <motion.ol
    variants={listContainer}
    initial="hidden"
    animate="shown"
    className="surface overflow-hidden py-1"
  >
    {rows.map((p) => {
      const isSelf = p.id === viewerId;
      const played = p.displayGames > 0;
      return (
        <motion.li
          key={p.id}
          variants={listItem}
          layout={rows.length <= MAX_ANIMATED_ROWS ? 'position' : false}
          layoutDependency={orderKey}
          transition={SPRING.soft}
        >
          <button
            type="button"
            onClick={() => onSelect(p.id)}
            className={`w-full min-h-16 px-4 py-2.5 text-left flex items-center gap-3 cursor-pointer transition-colors active:bg-slate-100 dark:active:bg-white/8 ${
              isSelf ? 'bg-emerald-50 dark:bg-emerald-400/10' : ''
            }`}
          >
            {ranked && (
              <span className="w-6 text-center font-score text-lg text-slate-500 dark:text-slate-400 shrink-0">
                {p.rank}
              </span>
            )}
            <Avatar name={p.name} seed={p.id} />
            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p.name}</span>
                {isSelf && <Badge inLine tone="brand">You</Badge>}
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {played ? (
                  <>
                    <span className="font-mono whitespace-nowrap">
                      {p.displayWins} won, {p.displayLosses} lost
                    </span>
                    <FormPips form={p.displayForm} size="sm" />
                  </>
                ) : (
                  'No matches yet'
                )}
              </span>
            </span>
            <NumberTicker
              value={p.displayRating}
              className={`font-score text-2xl shrink-0 ${
                played ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
              }`}
            />
          </button>
        </motion.li>
      );
    })}
  </motion.ol>
);

const HEAD = 'py-3 px-3 first:pl-5 last:pr-5 font-medium whitespace-nowrap';
const CELL = 'py-2.5 px-3 first:pl-5 last:pr-5 whitespace-nowrap';

/** The same ranking as a table once there is room for columns. */
export const StandingsTable: React.FC<StandingsRowsProps & { caption: string }> = ({
  rows,
  viewerId,
  orderKey,
  ranked,
  onSelect,
  caption,
}) => (
  <div className="surface overflow-hidden">
    <table className="w-full text-left">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-white/6">
          <th scope="col" className={`${HEAD} w-16`}>
            Rank
          </th>
          <th scope="col" className={HEAD}>
            Player
          </th>
          <th scope="col" className={`${HEAD} hidden lg:table-cell text-center`}>
            Tier
          </th>
          <th scope="col" className={`${HEAD} text-right`}>
            Won–lost
          </th>
          <th scope="col" className={`${HEAD} text-right`}>
            Win rate
          </th>
          <th scope="col" className={`${HEAD} hidden lg:table-cell text-right`} title="Points won minus points lost">
            Points +/−
          </th>
          <th scope="col" className={`${HEAD} pl-6!`}>
            Form
          </th>
          <th scope="col" className={`${HEAD} text-right`}>
            Rating
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200/70 dark:divide-white/6 text-xs">
        {rows.map((p) => {
          const isSelf = p.id === viewerId;
          const played = p.displayGames > 0;
          const none = <span className="text-slate-400 dark:text-slate-500">–</span>;
          return (
            <motion.tr
              key={p.id}
              layout={rows.length <= MAX_ANIMATED_ROWS ? 'position' : false}
              layoutDependency={orderKey}
              transition={SPRING.soft}
              onClick={() => onSelect(p.id)}
              className={`cursor-pointer transition-colors ${
                isSelf
                  ? 'bg-emerald-50 dark:bg-emerald-400/10 hover:bg-emerald-100/70 dark:hover:bg-emerald-400/14'
                  : 'hover:bg-slate-50 dark:hover:bg-white/4'
              }`}
            >
              <td className={`${CELL} font-score text-xl text-slate-500 dark:text-slate-400`}>{ranked ? p.rank : '–'}</td>
              <td className={`${CELL} w-full max-w-0`}>
                {/* The row handles the click; the button gives keyboards the same way in. */}
                <button
                  type="button"
                  className="max-w-full flex items-center gap-3 text-left cursor-pointer rounded-lg"
                >
                  <Avatar name={p.name} seed={p.id} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p.name}</span>
                      {isSelf && <Badge inLine tone="brand">You</Badge>}
                    </span>
                    <span className="block text-2xs text-slate-500 dark:text-slate-400 truncate">{p.playerTag}</span>
                  </span>
                </button>
              </td>
              <td className={`${CELL} hidden lg:table-cell text-center font-semibold text-slate-600 dark:text-slate-400`}>
                {p.tier}
              </td>
              <td className={`${CELL} text-right font-mono text-slate-800 dark:text-slate-200`}>
                {played ? `${p.displayWins}–${p.displayLosses}` : none}
              </td>
              <td className={`${CELL} text-right font-mono text-slate-800 dark:text-slate-200`}>
                {played ? `${p.displayWinRate.toFixed(0)}%` : none}
              </td>
              <td className={`${CELL} hidden lg:table-cell text-right font-mono text-slate-800 dark:text-slate-200`}>
                {played ? signed(p.displayPointDiff) : none}
              </td>
              <td className={`${CELL} pl-6!`}>
                {played ? <FormPips form={p.displayForm} /> : <span className="text-slate-500 dark:text-slate-400">No matches yet</span>}
              </td>
              <td className={`${CELL} text-right`}>
                <NumberTicker
                  value={p.displayRating}
                  className={`font-score text-2xl ${
                    played ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
              </td>
            </motion.tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

