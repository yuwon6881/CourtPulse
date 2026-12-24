import React, { useId, useState } from 'react';
import type { Club } from '../../types';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { Modal } from '../ui/Modal';

interface AddPlayerModalProps {
  open: boolean;
  onClose: () => void;
  /** The club a new player is put in. */
  club?: Club;
  onAdd: (data: { name: string; ratingScore: number }) => Promise<void>;
}

export const AddPlayerModal: React.FC<AddPlayerModalProps> = ({ open, onClose, club, onAdd }) => {
  const id = useId();
  const [name, setName] = useState('');
  const [rating, setRating] = useState(1200);
  const [errors, setErrors] = useState<{ name?: string; rating?: string }>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Enter their name.';
    if (Number.isNaN(Number(rating)) || rating < 800 || rating > 3000) {
      next.rating = 'Enter a rating from 800 to 3000.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSaving(true);
    try {
      await onAdd({ name: name.trim(), ratingScore: rating });
      setName('');
      setRating(1200);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      size="sm"
      title="Add player"
      description={club ? `They join ${club.name}.` : 'They can join a club afterwards.'}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>
            Add player
          </Button>
        </>
      }
    >
      <StyledInput
        id={`${id}-name`}
        label="Full name"
        type="text"
        maxLength={80}
        value={name}
        error={errors.name}
        onChange={(e) => {
          setName(e.target.value);
          setErrors((prev) => ({ ...prev, name: undefined }));
        }}
        placeholder="Jordan Lim"
      />
      <StyledInput
        id={`${id}-rating`}
        label="Starting rating"
        type="number"
        inputMode="numeric"
        min={800}
        max={3000}
        value={rating}
        error={errors.rating}
        helperText="1200 suits a regular club player. It moves with every match."
        onChange={(e) => {
          setRating(parseInt(e.target.value, 10) || 0);
          setErrors((prev) => ({ ...prev, rating: undefined }));
        }}
        className="font-mono no-spinner"
      />
    </Modal>
  );
};
