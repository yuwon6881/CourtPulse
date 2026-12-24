import React, { useEffect, useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { RacketGearItem, StringingLogEntry } from '../types/equipment';
import { paginatePlayerStringLogs } from '../utils/equipmentIndex';
import { calculateDaysElapsed } from '../utils/equipmentMath';
import { getRacketLabel } from '../utils/equipmentActions';
import { days, gearDate } from './gear/gearWording';
import { Badge, type BadgeTone } from './ui/Badge';
import { Button, IconButton } from './ui/Button';
import { ConfirmModal, StyledSelect } from './ui/FormControls';
import { collapse } from './ui/motion';

const HISTORY_PAGE_SIZE = 8;

const OUTCOME: Record<NonNullable<StringingLogEntry['outcome']>, { label: string; tone: BadgeTone }> = {
  active: { label: 'In use', tone: 'brand' },
  snapped: { label: 'Snapped', tone: 'danger' },
  cut_for_fresh_bed: { label: 'Replaced', tone: 'neutral' },
};

interface StringingHistoryProps {
  playerId: string;
  today: string;
  playerRackets: RacketGearItem[];
  racketById: Map<string, RacketGearItem>;
  sortedLogs: StringingLogEntry[];
  onClearArchived?: () => void;
}

export const EquipmentStringingHistory: React.FC<StringingHistoryProps> = ({
  playerId,
  today,
  playerRackets,
  racketById,
  sortedLogs,
  onClearArchived,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [page, setPage] = useState(1);
  const [filterRacketId, setFilterRacketId] = useState('');
  const panelId = useId();

  useEffect(() => {
    setPage(1);
    setFilterRacketId('');
  }, [playerId]);

  const history = useMemo(
    () =>
      paginatePlayerStringLogs({
        stringLogs: sortedLogs,
        racketById,
        page,
        pageSize: HISTORY_PAGE_SIZE,
        filterRacketId: filterRacketId || undefined,
        alreadyFilteredAndSorted: true,
      }),
    [sortedLogs, racketById, page, filterRacketId]
  );

  const archivedCount = sortedLogs.filter((l) => l.outcome !== 'active').length;

  return (
    <section aria-label="Stringing history" className="surface">
      <h2>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setIsOpen((prev) => !prev)}
          className="w-full min-h-14 px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left rounded-2xl cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/4"
        >
          <span className="text-base font-bold font-display text-slate-900 dark:text-white">
            Stringing history
            <span className="ml-1.5 font-mono font-semibold text-slate-400 dark:text-slate-500">
              {sortedLogs.length}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`size-5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </h2>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={panelId}
            variants={collapse}
            initial="closed"
            animate="open"
            exit="closed"
            className="overflow-hidden"
          >
            <div className="px-4 sm:px-5 pb-4 pt-1">
              {sortedLogs.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Each restring you log is kept here, so you can see how long your strings last.
                </p>
              ) : (
                <>
                  {playerRackets.length > 1 && (
                    <StyledSelect
                      aria-label="Filter history by racket"
                      value={filterRacketId}
                      onChange={(e) => {
                        setFilterRacketId(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">All rackets</option>
                      {playerRackets.map((r) => (
                        <option key={r.id} value={r.id}>
                          {getRacketLabel(r)}
                        </option>
                      ))}
                    </StyledSelect>
                  )}

                  {history.visibleLogs.length === 0 ? (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-4">Nothing logged for this racket yet.</p>
                  ) : (
                    <ul className="mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
                      {history.visibleLogs.map((log) => {
                        const span = calculateDaysElapsed(log.strungAtDate, log.brokenOrCutDate || today);
                        const status = log.outcome ?? 'active';
                        return (
                          <li key={log.id} className="py-3 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {log.stringModel}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                                {getRacketLabel(racketById.get(log.racketId))}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                Strung {gearDate(log.strungAtDate, today)},{' '}
                                {status === 'active' ? `${days(span)} so far` : `lasted ${days(span)}`}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-score text-xl text-slate-900 dark:text-white">{log.mainTensionLbs} lbs</p>
                              <Badge tone={OUTCOME[status].tone}>{OUTCOME[status].label}</Badge>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {(history.totalPages > 1 || (archivedCount > 0 && onClearArchived)) && (
                    <div className="flex items-center justify-between gap-2 pt-2">
                      {history.totalPages > 1 ? (
                        <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
                          <IconButton
                            size="sm"
                            label="Previous history page"
                            disabled={history.page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                          >
                            <ChevronLeft />
                          </IconButton>
                          <span className="font-mono">
                            {history.page} of {history.totalPages}
                          </span>
                          <IconButton
                            size="sm"
                            label="Next history page"
                            disabled={!history.hasMore}
                            onClick={() => setPage((p) => Math.min(history.totalPages, p + 1))}
                          >
                            <ChevronRight />
                          </IconButton>
                        </div>
                      ) : (
                        <span />
                      )}
                      {archivedCount > 0 && onClearArchived && (
                        <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)}>
                          Clear old strings
                        </Button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmModal
        open={confirmClear}
        title="Clear old strings?"
        description={
          <p>
            This deletes the record of {archivedCount === 1 ? '1 old string' : `${archivedCount} old strings`}. The strings
            you are using now stay. It can’t be undone.
          </p>
        }
        confirmLabel="Clear old strings"
        variant="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          onClearArchived?.();
          setConfirmClear(false);
        }}
      />
    </section>
  );
};
