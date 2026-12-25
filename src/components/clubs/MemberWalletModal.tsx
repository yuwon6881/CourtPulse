import React, { useEffect, useId, useRef, useState } from 'react';
import type { Club, Player, PlayerBenefitWallet } from '../../types';
import { getClubCurrencySymbol } from '../../utils/badmintonLogic';
import { EMPTY_WALLET, type WalletUpdate } from '../../utils/walletLedger';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { Modal } from '../ui/Modal';
import { SwitchRow } from './SwitchRow';

interface MemberWalletModalProps {
  target: { player: Player; club: Club; wallet: PlayerBenefitWallet } | null;
  onClose: () => void;
  /** Goes through `useWalletChange`, which asks first when old bills could be paid with it. */
  onRequest: (update: WalletUpdate) => Promise<void>;
}

/** Club owner: a member's credit, free passes and VIP status in one club, set to exact values. */
export const MemberWalletModal: React.FC<MemberWalletModalProps> = ({ target, onClose, onRequest }) => {
  const id = useId();
  const [credit, setCredit] = useState('0');
  const [passes, setPasses] = useState('0');
  const [vip, setVip] = useState(false);
  const [errors, setErrors] = useState<{ credit?: string; passes?: string }>({});
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  /** What the fields started from. Only the difference is saved, so someone else’s change is kept. */
  const opened = useRef<PlayerBenefitWallet>(EMPTY_WALLET);

  useEffect(() => {
    if (!target) return;
    opened.current = target.wallet;
    setCredit(String(Number(target.wallet.creditBalance.toFixed(2))));
    setPasses(String(Math.floor(target.wallet.freeSessionPasses)));
    setVip(Boolean(target.wallet.waiveAllFees));
    setErrors({});
  }, [target?.player.id, target?.club.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || busy.current) return;
    const next: typeof errors = {};
    if (Number.isNaN(Number(credit)) || Number(credit) < 0) next.credit = 'Credit can’t be negative.';
    if (Number.isNaN(Number(passes)) || Number(passes) < 0) next.passes = 'Use 0 or more passes.';
    setErrors(next);
    if (next.credit || next.passes) return;
    const was = opened.current;
    const creditDelta = Number((Number(credit || 0) - was.creditBalance).toFixed(2));
    const passDelta = Math.floor(Number(passes || 0)) - Math.floor(was.freeSessionPasses);
    const vipChanged = vip !== Boolean(was.waiveAllFees);
    if (creditDelta === 0 && passDelta === 0 && !vipChanged) {
      onClose();
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      await onRequest({ creditDelta, passDelta, ...(vipChanged ? { waiveAllFees: vip } : {}) });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const symbol = target ? getClubCurrencySymbol(target.club) : '';
  return (
    <Modal
      isOpen={Boolean(target)}
      title="Credit and passes"
      description={target ? `${target.player.name} at ${target.club.name}` : undefined}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <StyledInput
          id={`${id}-credit`}
          label="Credit"
          type="number"
          inputMode="decimal"
          step="0.5"
          min="0"
          prefixText={symbol}
          value={credit}
          error={errors.credit}
          onChange={(e) => {
            setCredit(e.target.value);
            setErrors((prev) => ({ ...prev, credit: undefined }));
          }}
          className="font-mono no-spinner"
        />
        <StyledInput
          id={`${id}-passes`}
          label="Free passes"
          type="number"
          inputMode="numeric"
          step="1"
          min="0"
          value={passes}
          error={errors.passes}
          onChange={(e) => {
            setPasses(e.target.value);
            setErrors((prev) => ({ ...prev, passes: undefined }));
          }}
          className="font-mono no-spinner"
        />
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400">
        Used when a session is split: a pass covers their own seat, then credit pays whatever is left.
      </p>
      <SwitchRow
        label="Never charge (VIP)"
        description="Every new split in this club costs them nothing."
        checked={vip}
        onChange={setVip}
      />
    </Modal>
  );
};
