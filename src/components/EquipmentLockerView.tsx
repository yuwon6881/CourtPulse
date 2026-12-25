import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Feather, Plus } from 'lucide-react';
import { motion } from 'motion/react';
import type { EquipmentLockerViewProps, UsageProfilePreset } from '../types/equipment';
import {
  INITIAL_CONSUMABLES,
  INITIAL_PLAYER_PROFILES,
  INITIAL_RACKETS,
  INITIAL_STRING_LOGS,
} from '../data/seedEquipment';
import { createEquipmentIndex } from '../utils/equipmentIndex';
import { getUsageProfileConfig, todayIsoDate } from '../utils/equipmentMath';
import { EMPTY_EQUIPMENT_STORE, type EquipmentStoreState } from '../utils/equipmentStorage';
import { useEquipmentStore } from './useEquipmentStore';
import { EquipmentLockerStats } from './EquipmentLockerSummary';
import { EquipmentSection } from './EquipmentSection';
import {
  type AddRacketPayload,
  type AddShuttleTubePayload,
  type GripChangePayload,
  type RestringPayload,
  addRacketToLocker,
  addShuttleTube,
  changeRacketGrip,
  clearArchivedStringLogs,
  finishShuttleTube,
  getRacketLabel,
  markRacketStringSnapped,
  removeShuttleTube,
  restockShuttleTube,
  restringRacket,
  rewrapRacketGrip,
  setPlayerProfilePreset,
  takeShuttleFromTube,
} from '../utils/equipmentActions';
import {
  AddRacketModal,
  AddShuttleTubeModal,
  ChangeGripModal,
  RestringModal,
} from './EquipmentModals';
import { EquipmentRacketRow } from './EquipmentRacketRow';
import { EquipmentShuttleTubeRow } from './EquipmentShuttleTubeRow';
import { EquipmentStringingHistory } from './EquipmentStringingHistory';
import { CARE_LABEL, careSummary } from './gear/gearWording';
import { BadmintonRacketIcon } from './ui/BadmintonIcons';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { FormAlertBanner, SegmentedControl } from './ui/FormControls';
import { listContainer, listItem } from './ui/motion';
import { PageHeader } from './ui/PageHeader';
import { Skeleton } from './ui/Skeleton';
import { Toast } from './ui/Toast';

const IS_DEV_MODE = Boolean(import.meta.env.DEV);

const DEV_SEED_EQUIPMENT_STORE: EquipmentStoreState = {
  rackets: INITIAL_RACKETS,
  stringLogs: INITIAL_STRING_LOGS,
  consumables: INITIAL_CONSUMABLES,
  playerProfiles: INITIAL_PLAYER_PROFILES,
};

const PROFILE_OPTIONS: { value: UsageProfilePreset; label: string }[] = (
  ['cost_saving', 'balanced', 'performance'] as const
).map((value) => ({ value, label: CARE_LABEL[value] }));

const CARE_SCHEDULE_PREF_KEY = 'courtpulse_care_schedule_pref_v1';

function loadRememberedCarePreset(playerId: string): UsageProfilePreset | null {
  try {
    const raw = localStorage.getItem(CARE_SCHEDULE_PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const val = parsed[playerId];
    if (val === 'cost_saving' || val === 'balanced' || val === 'performance') {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

function saveRememberedCarePreset(playerId: string, preset: UsageProfilePreset): void {
  try {
    const raw = localStorage.getItem(CARE_SCHEDULE_PREF_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[playerId] = preset;
    localStorage.setItem(CARE_SCHEDULE_PREF_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

type ModalState =
  | { kind: 'none' }
  | { kind: 'restring'; racketId: string }
  | { kind: 'grip'; racketId: string }
  | { kind: 'add_racket' }
  | { kind: 'add_tube' };

export const EquipmentLockerView: React.FC<EquipmentLockerViewProps> = ({
  player,
  canEdit,
  cloudOwnerId,
}) => {
  const { store, setStore, status, syncError, retrySync } = useEquipmentStore(
    cloudOwnerId,
    IS_DEV_MODE && !cloudOwnerId ? DEV_SEED_EQUIPMENT_STORE : EMPTY_EQUIPMENT_STORE
  );
  const [rememberedPreset, setRememberedPreset] = useState<UsageProfilePreset | null>(() =>
    loadRememberedCarePreset(player.id)
  );
  const [feedback, setFeedback] = useState('');
  const [modal, setModal] = useState<ModalState>({ kind: 'none' });
  const today = todayIsoDate();
  const isEditable = canEdit && status !== 'loading' && status !== 'error';

  useEffect(() => {
    setRememberedPreset(loadRememberedCarePreset(player.id));
  }, [player.id]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(''), 2500);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const activeProfilePreset: UsageProfilePreset =
    rememberedPreset ??
    store.playerProfiles?.[player.id] ??
    player.defaultProfile ??
    'balanced';
  const activeProfileConfig = getUsageProfileConfig(activeProfilePreset);

  const equipmentIndex = useMemo(
    () =>
      createEquipmentIndex({
        playerId: player.id,
        rackets: store.rackets,
        stringLogs: store.stringLogs,
        consumables: store.consumables,
        profilePreset: activeProfilePreset,
        playerMatchesPlayed: player.matchesPlayed,
        referenceDate: today,
      }),
    [player.id, player.matchesPlayed, store, activeProfilePreset, today]
  );
  const { playerRackets, racketById, shuttleTubes, summary } = equipmentIndex;

  const racketLabel = useCallback(
    (racketId: string) => getRacketLabel(racketById.get(racketId)),
    [racketById]
  );
  const tubeLabel = useCallback(
    (tubeId: string) =>
      store.consumables.find((c) => c.id === tubeId)?.brandModel ?? 'tube',
    [store.consumables]
  );

  const closeModal = useCallback(() => setModal({ kind: 'none' }), []);

  const handleSelectProfilePreset = (preset: UsageProfilePreset) => {
    saveRememberedCarePreset(player.id, preset);
    setRememberedPreset(preset);
    setStore((prev) => setPlayerProfilePreset(prev, player.id, preset));
    setFeedback(`Care schedule set to ${CARE_LABEL[preset].toLowerCase()}`);
  };

  const handleRestring = useCallback(
    (payload: RestringPayload) => {
      setStore((prev) =>
        restringRacket(prev, payload, { today, newLogId: `slog-${Date.now()}` })
      );
      setFeedback(
        `${racketLabel(payload.racketId)} restrung at ${payload.mainTensionLbs} lbs`
      );
    },
    [today, racketLabel]
  );

  const handleQuickRepeatRestring = useCallback(
    (racketId: string) => {
      const prevLog =
        equipmentIndex.activeLogByRacketId.get(racketId) ||
        equipmentIndex.latestLogByRacketId.get(racketId);
      if (!prevLog) return;
      handleRestring({
        racketId,
        stringModel: prevLog.stringModel,
        gaugeMm: prevLog.gaugeMm,
        mainTensionLbs: prevLog.mainTensionLbs,
        crossTensionLbs: prevLog.crossTensionLbs,
        strungAtDate: today,
      });
    },
    [equipmentIndex, handleRestring, today]
  );

  const handleMarkSnapped = useCallback(
    (racketId: string) => {
      setStore((prev) => markRacketStringSnapped(prev, racketId, today));
      setFeedback(`${racketLabel(racketId)} needs a restring`);
    },
    [today, racketLabel]
  );

  const handleRewrapGrip = useCallback(
    (racketId: string) => {
      setStore((prev) => rewrapRacketGrip(prev, racketId, today));
      setFeedback(`Fresh grip on ${racketLabel(racketId)}`);
    },
    [today, racketLabel]
  );

  const handleChangeGrip = useCallback(
    (payload: GripChangePayload) => {
      setStore((prev) => changeRacketGrip(prev, payload));
      setFeedback(`${payload.gripBrandModel} is now on ${racketLabel(payload.racketId)}`);
    },
    [racketLabel]
  );

  const handleAddRacket = (payload: AddRacketPayload) => {
    const stamp = Date.now();
    setStore((prev) =>
      addRacketToLocker(prev, payload, {
        playerId: player.id,
        today,
        racketId: `rkt-${stamp}`,
        logId: `slog-init-${stamp}`,
      })
    );
    setFeedback(`${payload.nickname || payload.model} added`);
  };

  const handleUseShuttle = useCallback(
    (tubeId: string) => {
      setStore((prev) => takeShuttleFromTube(prev, tubeId));
      setFeedback(`Took one shuttle from ${tubeLabel(tubeId)}`);
    },
    [tubeLabel]
  );

  const handleFinishTube = useCallback(
    (tubeId: string) => {
      setStore((prev) => finishShuttleTube(prev, tubeId));
      setFeedback(`${tubeLabel(tubeId)} is empty`);
    },
    [tubeLabel]
  );

  const handleRestockTube = useCallback(
    (tubeId: string) => {
      setStore((prev) => restockShuttleTube(prev, tubeId, today));
      setFeedback(`Refilled ${tubeLabel(tubeId)}`);
    },
    [today, tubeLabel]
  );

  const handleRemoveTube = useCallback(
    (tubeId: string) => {
      setStore((prev) => removeShuttleTube(prev, tubeId));
      setFeedback(`${tubeLabel(tubeId)} removed`);
    },
    [tubeLabel]
  );

  const handleAddTube = (payload: AddShuttleTubePayload) => {
    setStore((prev) =>
      addShuttleTube(prev, payload, { playerId: player.id, today, tubeId: `cons-${Date.now()}` })
    );
    setFeedback(`${payload.brandModel} added with ${payload.shuttleCount} shuttles`);
  };

  const handleClearArchived = () => {
    const playerRacketIds = new Set(playerRackets.map((r) => r.id));
    setStore((prev) => clearArchivedStringLogs(prev, playerRacketIds));
    setFeedback('Old strings cleared');
  };

  const modalRacketId =
    modal.kind === 'restring' || modal.kind === 'grip' ? modal.racketId : '';
  const restringLog =
    equipmentIndex.activeLogByRacketId.get(modalRacketId) ||
    equipmentIndex.latestLogByRacketId.get(modalRacketId);

  const isSaving = status === 'saving' && canEdit;
  const openAddRacket = () => setModal({ kind: 'add_racket' });
  const openAddTube = () => setModal({ kind: 'add_tube' });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gear locker"
        subtitle={<span aria-live="polite">{isSaving ? 'Saving…' : 'Strings, grips and shuttles'}</span>}
        actions={
          isEditable && (
            <Button variant="primary" icon={<Plus />} onClick={openAddRacket}>
              Add racket
            </Button>
          )
        }
      />

      {syncError && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <FormAlertBanner message={syncError} variant="warning" className="flex-1" />
          <Button onClick={retrySync}>Try again</Button>
        </div>
      )}

      {status === 'loading' ? (
        <div role="status" aria-label="Loading gear" className="space-y-6">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <Skeleton className="h-52 w-full rounded-2xl" />
              <Skeleton className="h-52 w-full rounded-2xl" />
            </div>
            <div className="lg:col-span-5 space-y-4">
              <Skeleton className="h-40 w-full rounded-2xl" />
              <Skeleton className="h-14 w-full rounded-2xl" />
            </div>
          </div>
        </div>
      ) : (
        <>
          {(playerRackets.length > 0 || shuttleTubes.length > 0) && <EquipmentLockerStats summary={summary} />}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <EquipmentSection
              title="Rackets"
              count={playerRackets.length || undefined}
              className="lg:col-span-7"
            >
              {playerRackets.length === 0 ? (
                <EmptyState
                  icon={<BadmintonRacketIcon />}
                  title="No rackets yet"
                  action={
                    isEditable && (
                      <Button icon={<Plus />} onClick={openAddRacket}>
                        Add racket
                      </Button>
                    )
                  }
                >
                  Add one to track its string and grip, and know when each is due.
                </EmptyState>
              ) : (
                <motion.div variants={listContainer} initial="hidden" animate="shown" className="space-y-4">
                  {playerRackets.map((racket) => {
                    const rec = equipmentIndex.durationRecByRacketId.get(racket.id);
                    const gripStatus = equipmentIndex.gripStatusByRacketId.get(racket.id);
                    if (!rec || !gripStatus) return null;
                    return (
                      <motion.div key={racket.id} variants={listItem}>
                        <EquipmentRacketRow
                          racket={racket}
                          today={today}
                          currentLog={equipmentIndex.activeLogByRacketId.get(racket.id)}
                          latestLog={equipmentIndex.latestLogByRacketId.get(racket.id)}
                          durationRec={rec}
                          gripStatus={gripStatus}
                          profilePreset={activeProfilePreset}
                          readOnly={!isEditable}
                          onOpenRestring={(id) => setModal({ kind: 'restring', racketId: id })}
                          onQuickRepeatRestring={handleQuickRepeatRestring}
                          onMarkSnapped={handleMarkSnapped}
                          onResetGrip={handleRewrapGrip}
                          onOpenChangeGrip={(id) => setModal({ kind: 'grip', racketId: id })}
                        />
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </EquipmentSection>

            <div className="lg:col-span-5 space-y-6 min-w-0">
              <EquipmentSection
                title="Shuttle tubes"
                count={shuttleTubes.length || undefined}
                action={
                  isEditable && (
                    <Button size="sm" icon={<Plus />} onClick={openAddTube}>
                      Add tube
                    </Button>
                  )
                }
              >
                {shuttleTubes.length === 0 ? (
                  <EmptyState icon={<Feather />} title="No shuttles yet" size="inline" className="surface">
                    Add a tube and tick shuttles off as you use them.
                  </EmptyState>
                ) : (
                  <ul className="surface px-4 sm:px-5 divide-y divide-slate-200/70 dark:divide-white/6">
                    {shuttleTubes.map((tube) => (
                      <EquipmentShuttleTubeRow
                        key={tube.id}
                        tube={tube}
                        today={today}
                        lowThreshold={activeProfileConfig.shuttleLowThreshold}
                        readOnly={!isEditable}
                        onUseShuttle={handleUseShuttle}
                        onFinishTube={handleFinishTube}
                        onRestockTube={handleRestockTube}
                        onRemoveFinishedTube={handleRemoveTube}
                      />
                    ))}
                  </ul>
                )}
              </EquipmentSection>

              <section aria-label="Care schedule" className="surface p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Care schedule</h2>
                {canEdit ? (
                  <SegmentedControl
                    size="sm"
                    fullWidth
                    className="mt-3 [&>button]:px-2"
                    options={PROFILE_OPTIONS}
                    value={activeProfilePreset}
                    onChange={handleSelectProfilePreset}
                  />
                ) : (
                  <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                    {CARE_LABEL[activeProfilePreset]}
                  </p>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-3 text-pretty">
                  {careSummary(activeProfilePreset)}
                </p>
              </section>

              <EquipmentStringingHistory
                playerId={player.id}
                today={today}
                playerRackets={playerRackets}
                racketById={racketById}
                sortedLogs={equipmentIndex.playerStringLogsSorted}
                onClearArchived={isEditable ? handleClearArchived : undefined}
              />
            </div>
          </div>
        </>
      )}

      <Toast message={feedback || null} tone="success" onDismiss={() => setFeedback('')} />

      <RestringModal
        isOpen={modal.kind === 'restring'}
        today={today}
        rackets={playerRackets}
        defaultRacketId={modalRacketId}
        defaultStringModel={restringLog?.stringModel}
        defaultTensionLbs={restringLog?.mainTensionLbs}
        onClose={closeModal}
        onSubmit={handleRestring}
      />
      <ChangeGripModal
        isOpen={modal.kind === 'grip'}
        today={today}
        rackets={playerRackets}
        defaultRacketId={modalRacketId}
        defaultGripBrandModel={racketById.get(modalRacketId)?.gripBrandModel}
        onClose={closeModal}
        onSubmit={handleChangeGrip}
      />
      <AddRacketModal
        isOpen={modal.kind === 'add_racket'}
        today={today}
        onClose={closeModal}
        onAddRacket={handleAddRacket}
      />
      <AddShuttleTubeModal
        isOpen={modal.kind === 'add_tube'}
        onClose={closeModal}
        onAddTube={handleAddTube}
      />
    </div>
  );
};
