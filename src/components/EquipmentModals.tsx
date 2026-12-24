import React, { useEffect, useState } from 'react';
import { Feather, Hand } from 'lucide-react';
import type { RacketGearItem } from '../types/equipment';
import type {
  AddRacketPayload,
  AddShuttleTubePayload,
  GripChangePayload,
  RestringPayload,
} from '../utils/equipmentActions';
import { getRacketLabel } from '../utils/equipmentActions';
import { BadmintonRacketIcon } from './ui/BadmintonIcons';
import { Button } from './ui/Button';
import { ChoiceChips } from './ui/ChoiceChips';
import { StyledInput, StyledSelect } from './ui/FormControls';
import { Modal } from './ui/Modal';

const TENSION_OPTIONS = [22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const POPULAR_STRINGS = ['Yonex Exbolt 65', 'Yonex BG80', 'Yonex BG65 Ti', 'Yonex Aerobite'].map((value) => ({
  value,
  label: value.replace(/^Yonex /, ''),
}));
const POPULAR_GRIPS = ['Yonex Super Grap', 'Victor Towel Grip', 'Li-Ning GP1000'].map((value) => ({
  value,
  label: value.replace(/^(Yonex|Victor|Li-Ning) /, ''),
}));
const DEFAULT_TENSION_LBS = 27;
const DEFAULT_GAUGE_MM = 0.66;
const DEFAULT_GRIP_MODEL = 'Yonex Super Grap';

function racketOptionLabel(racket: RacketGearItem): string {
  const fullModel = `${racket.brand} ${racket.model}`.trim();
  return racket.nickname && racket.nickname !== racket.model
    ? `${racket.nickname} (${racket.model})`
    : fullModel || getRacketLabel(racket);
}

const TensionSelect: React.FC<{
  id: string;
  value: number;
  onChange: (lbs: number) => void;
}> = ({ id, value, onChange }) => (
  <StyledSelect
    id={id}
    label="Tension"
    value={value}
    onChange={(e) => onChange(Number(e.target.value))}
  >
    {TENSION_OPTIONS.map((lbs) => (
      <option key={lbs} value={lbs}>
        {`${lbs} lbs`}
      </option>
    ))}
  </StyledSelect>
);

const RacketSelect: React.FC<{
  id: string;
  rackets: RacketGearItem[];
  value: string;
  onChange: (racketId: string) => void;
}> = ({ id, rackets, value, onChange }) => (
  <StyledSelect
    id={id}
    label="Racket"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {rackets.map((r) => (
      <option key={r.id} value={r.id}>
        {racketOptionLabel(r)}
      </option>
    ))}
  </StyledSelect>
);

const ModalActions: React.FC<{ onCancel: () => void; submitLabel: string }> = ({
  onCancel,
  submitLabel,
}) => (
  <>
    <Button onClick={onCancel}>Cancel</Button>
    <Button type="submit" variant="primary">
      {submitLabel}
    </Button>
  </>
);

interface RestringModalProps {
  isOpen: boolean;
  today: string;
  rackets: RacketGearItem[];
  defaultRacketId: string;
  defaultStringModel?: string;
  defaultTensionLbs?: number;
  onClose: () => void;
  onSubmit: (payload: RestringPayload) => void;
}

export const RestringModal: React.FC<RestringModalProps> = ({
  isOpen,
  today,
  rackets,
  defaultRacketId,
  defaultStringModel = '',
  defaultTensionLbs = DEFAULT_TENSION_LBS,
  onClose,
  onSubmit,
}) => {
  const [racketId, setRacketId] = useState(defaultRacketId);
  const [stringModel, setStringModel] = useState(defaultStringModel);
  const [tensionLbs, setTensionLbs] = useState(defaultTensionLbs);
  const [strungAtDate, setStrungAtDate] = useState(today);
  const [stringError, setStringError] = useState('');
  const [dateError, setDateError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setRacketId(defaultRacketId);
    setStringModel(defaultStringModel);
    setTensionLbs(defaultTensionLbs);
    setStrungAtDate(today);
    setStringError('');
    setDateError('');
  }, [isOpen, defaultRacketId, defaultStringModel, defaultTensionLbs, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedString = stringModel.trim();
    if (!racketId) return;
    const sErr = !trimmedString ? 'Enter the string you put in.' : '';
    const dErr =
      !strungAtDate
        ? 'Pick the day it was strung.'
        : strungAtDate > today
        ? 'Pick today or an earlier day.'
        : '';
    setStringError(sErr);
    setDateError(dErr);
    if (sErr || dErr) return;

    onSubmit({
      racketId,
      stringModel: trimmedString,
      gaugeMm: DEFAULT_GAUGE_MM,
      mainTensionLbs: tensionLbs,
      crossTensionLbs: tensionLbs,
      strungAtDate: strungAtDate || today,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Restring"
      description="Log the new string and its condition starts fresh."
      icon={<BadmintonRacketIcon />}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={<ModalActions onCancel={onClose} submitLabel="Save restring" />}
    >
      <RacketSelect
        id="restring-racket"
        rackets={rackets}
        value={racketId}
        onChange={setRacketId}
      />
      <div className="space-y-2">
        <StyledInput
          id="restring-string-input"
          label="String"
          value={stringModel}
          error={stringError}
          onChange={(e) => {
            setStringModel(e.target.value);
            if (stringError) setStringError('');
          }}
          placeholder="Yonex Exbolt 65"
        />
        <ChoiceChips
          label="Popular strings"
          options={POPULAR_STRINGS}
          value={stringModel.trim()}
          onChange={(preset) => {
            setStringModel(preset);
            if (stringError) setStringError('');
          }}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <TensionSelect id="restring-tension" value={tensionLbs} onChange={setTensionLbs} />
        <StyledInput
          id="restring-date-input"
          label="Strung on"
          type="date"
          max={today}
          value={strungAtDate}
          error={dateError}
          onChange={(e) => {
            setStrungAtDate(e.target.value);
            if (dateError) setDateError('');
          }}
        />
      </div>
    </Modal>
  );
};

interface ChangeGripModalProps {
  isOpen: boolean;
  today: string;
  rackets: RacketGearItem[];
  defaultRacketId: string;
  defaultGripBrandModel?: string;
  onClose: () => void;
  onSubmit: (payload: GripChangePayload) => void;
}

export const ChangeGripModal: React.FC<ChangeGripModalProps> = ({
  isOpen,
  today,
  rackets,
  defaultRacketId,
  defaultGripBrandModel = DEFAULT_GRIP_MODEL,
  onClose,
  onSubmit,
}) => {
  const [racketId, setRacketId] = useState(defaultRacketId);
  const [gripBrandModel, setGripBrandModel] = useState(defaultGripBrandModel);
  const [wrappedAtDate, setWrappedAtDate] = useState(today);
  const [gripError, setGripError] = useState('');
  const [dateError, setDateError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setRacketId(defaultRacketId);
    setGripBrandModel(defaultGripBrandModel);
    setWrappedAtDate(today);
    setGripError('');
    setDateError('');
  }, [isOpen, defaultRacketId, defaultGripBrandModel, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedGrip = gripBrandModel.trim();
    if (!racketId) return;
    const gErr = !trimmedGrip ? 'Enter the grip you put on.' : '';
    const dErr =
      !wrappedAtDate
        ? 'Pick the day it was wrapped.'
        : wrappedAtDate > today
        ? 'Pick today or an earlier day.'
        : '';
    setGripError(gErr);
    setDateError(dErr);
    if (gErr || dErr) return;

    onSubmit({
      racketId,
      gripBrandModel: trimmedGrip,
      wrappedAtDate: wrappedAtDate || today,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Change grip"
      icon={<Hand />}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={<ModalActions onCancel={onClose} submitLabel="Save grip" />}
    >
      <RacketSelect
        id="grip-modal-racket"
        rackets={rackets}
        value={racketId}
        onChange={setRacketId}
      />
      <div className="space-y-2">
        <StyledInput
          id="grip-modal-model-input"
          label="Grip"
          value={gripBrandModel}
          error={gripError}
          onChange={(e) => {
            setGripBrandModel(e.target.value);
            if (gripError) setGripError('');
          }}
          placeholder="Yonex Super Grap"
        />
        <ChoiceChips
          label="Popular grips"
          options={POPULAR_GRIPS}
          value={gripBrandModel.trim()}
          onChange={(preset) => {
            setGripBrandModel(preset);
            if (gripError) setGripError('');
          }}
        />
      </div>
      <StyledInput
        id="grip-modal-date-input"
        label="Wrapped on"
        type="date"
        max={today}
        value={wrappedAtDate}
        error={dateError}
        onChange={(e) => {
          setWrappedAtDate(e.target.value);
          if (dateError) setDateError('');
        }}
      />
    </Modal>
  );
};

interface AddRacketModalProps {
  isOpen: boolean;
  today: string;
  onClose: () => void;
  onAddRacket: (payload: AddRacketPayload) => void;
}

export const AddRacketModal: React.FC<AddRacketModalProps> = ({
  isOpen,
  today,
  onClose,
  onAddRacket,
}) => {
  const [racketModel, setRacketModel] = useState('');
  const [nickname, setNickname] = useState('');
  const [installedString, setInstalledString] = useState('');
  const [installedGrip, setInstalledGrip] = useState(DEFAULT_GRIP_MODEL);
  const [tensionLbs, setTensionLbs] = useState(DEFAULT_TENSION_LBS);
  const [strungAtDate, setStrungAtDate] = useState(today);
  const [modelError, setModelError] = useState('');
  const [stringError, setStringError] = useState('');
  const [dateError, setDateError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setRacketModel('');
    setNickname('');
    setInstalledString('');
    setInstalledGrip(DEFAULT_GRIP_MODEL);
    setTensionLbs(DEFAULT_TENSION_LBS);
    setStrungAtDate(today);
    setModelError('');
    setStringError('');
    setDateError('');
  }, [isOpen, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedModel = racketModel.trim();
    const trimmedString = installedString.trim();
    const mErr = !trimmedModel ? 'Enter the racket’s brand and model.' : '';
    const sErr = !trimmedString ? 'Enter the string it has now.' : '';
    const dErr =
      !strungAtDate
        ? 'Pick the day it was strung.'
        : strungAtDate > today
        ? 'Pick today or an earlier day.'
        : '';

    setModelError(mErr);
    setStringError(sErr);
    setDateError(dErr);
    if (mErr || sErr || dErr) return;

    onAddRacket({
      nickname: nickname.trim() || trimmedModel,
      brand: '',
      model: trimmedModel,
      initialStringModel: trimmedString,
      initialGaugeMm: DEFAULT_GAUGE_MM,
      initialMainLbs: tensionLbs,
      initialCrossLbs: tensionLbs,
      strungAtDate: strungAtDate || today,
      gripBrandModel: installedGrip.trim() || DEFAULT_GRIP_MODEL,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Add racket"
      icon={<BadmintonRacketIcon />}
      size="lg"
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={<ModalActions onCancel={onClose} submitLabel="Add racket" />}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StyledInput
          id="racket-model-input"
          label="Racket model"
          value={racketModel}
          error={modelError}
          onChange={(e) => {
            setRacketModel(e.target.value);
            if (modelError) setModelError('');
          }}
          placeholder="Yonex Astrox 88D Pro"
        />
        <StyledInput
          id="racket-custom-label"
          label="Nickname"
          hint="Optional"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="Doubles racket"
        />
        <StyledInput
          id="racket-string-input"
          label="String"
          value={installedString}
          error={stringError}
          onChange={(e) => {
            setInstalledString(e.target.value);
            if (stringError) setStringError('');
          }}
          placeholder="Yonex Exbolt 65"
        />
        <StyledInput
          id="racket-grip-input"
          label="Grip"
          value={installedGrip}
          onChange={(e) => setInstalledGrip(e.target.value)}
          placeholder="Yonex Super Grap"
        />
        <TensionSelect id="racket-tension" value={tensionLbs} onChange={setTensionLbs} />
        <StyledInput
          id="racket-strung-date"
          label="Strung and wrapped on"
          type="date"
          max={today}
          value={strungAtDate}
          error={dateError}
          onChange={(e) => {
            setStrungAtDate(e.target.value);
            if (dateError) setDateError('');
          }}
        />
      </div>
    </Modal>
  );
};

interface AddShuttleTubeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTube: (payload: AddShuttleTubePayload) => void;
}

export const AddShuttleTubeModal: React.FC<AddShuttleTubeModalProps> = ({
  isOpen,
  onClose,
  onAddTube,
}) => {
  const [brandModel, setBrandModel] = useState('');
  const [shuttleCountText, setShuttleCountText] = useState('12');
  const [brandError, setBrandError] = useState('');
  const [countError, setCountError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setBrandModel('');
    setShuttleCountText('12');
    setBrandError('');
    setCountError('');
  }, [isOpen]);

  const shuttleCount = Number.parseInt(shuttleCountText, 10);
  const isCountValid =
    Number.isInteger(shuttleCount) && shuttleCount >= 1 && shuttleCount <= 24;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = brandModel.trim();
    const bErr = !trimmed ? 'Enter the shuttle’s brand or model.' : '';
    const cErr = !isCountValid
      ? 'Enter a whole number between 1 and 24.'
      : '';
    setBrandError(bErr);
    setCountError(cErr);
    if (bErr || cErr) return;

    onAddTube({ brandModel: trimmed, shuttleCount });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Add tube"
      icon={<Feather />}
      onClose={onClose}
      onSubmit={handleSubmit}
      footer={
        <ModalActions
          onCancel={onClose}
          submitLabel="Add tube"
        />
      }
    >
      <StyledInput
        id="shuttle-tube-description"
        label="Shuttle"
        value={brandModel}
        error={brandError}
        onChange={(e) => {
          setBrandModel(e.target.value);
          if (brandError) setBrandError('');
        }}
        placeholder="Yonex AS-50"
      />
      <StyledInput
        id="shuttle-tube-quantity"
        label="How many shuttles"
        type="number"
        inputMode="numeric"
        value={shuttleCountText}
        error={countError}
        onChange={(e) => {
          setShuttleCountText(e.target.value);
          if (countError) setCountError('');
        }}
        className="font-mono tabular-nums"
      />
    </Modal>
  );
};
