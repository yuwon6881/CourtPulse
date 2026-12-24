import React, { useEffect, useId, useState } from 'react';
import type { Club, Player, PlayerBenefitWallet } from '../../types';
import { getClubCurrencySymbol } from '../../utils/badmintonLogic';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { Modal } from '../ui/Modal';
import { SwitchRow } from './SwitchRow';

interface MemberWalletModalProps {
  target: { player: Player; club: Club; wallet: PlayerBenefitWallet } | null;
  onClose: () => void;
  onSave: (playerId: string, updates: PlayerBenefitWallet, clubId: string) => Promise<void>;
}

/** Club owner: a member's credit, free passes and VIP status in one club, set to exact values. */
export const MemberWalletModal: React.FC<MemberWalletModalProps> = ({ target, onClose, onSave }) => {
  const id = useId();
  const [credit, setCredit] = useState('0');
  const [passes, setPasses] = useState('0');
  const [vip, setVip] = useState(false);
  const [errors, setErrors] = useState<{ credit?: string; passes?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setCredit(String(Number(target.wallet.creditBalance.toFixed(2))));
    setPasses(String(Math.floor(target.wallet.freeSessionPasses)));
    setVip(Boolean(target.wallet.waiveAllFees));
    setErrors({});
  }, [target?.player.id, target?.club.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || saving) return;
    const next: typeof errors = {};
    if (Number.isNaN(Number(credit)) || Number(credit) < 0) next.credit = 'Credit can’t be negative.';
    if (Number.isNaN(Number(passes)) || Number(passes) < 0) next.passes = 'Use 0 or more passes.';
    setErrors(next);
    if (next.credit || next.passes) return;
    setSaving(true);
    try {
      await onSave(
        target.player.id,
        {
          creditBalance: Math.max(0, Number(credit || 0)),
          freeSessionPasses: Math.max(0, Math.floor(Number(passes || 0))),
          waiveAllFees: vip,
        },
        target.club.id
      );
      onClose();
    } finally {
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
          className={`font-mono no-spinner ${symbol.length > 2 ? 'pl-12' : symbol.length > 1 ? 'pl-10' : ''}`}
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
        A pass covers their own seat in one session. Credit then pays whatever is left.
      </p>
      <SwitchRow
        label="Never charge (VIP)"
        description="They owe nothing in this club, now or later."
        checked={vip}
        onChange={setVip}
      />
    </Modal>
  );
};
