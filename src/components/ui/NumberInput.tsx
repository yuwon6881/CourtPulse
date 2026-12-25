import React, { useState } from 'react';
import { StyledInput } from './FormControls';
import { numberFromText, shownNumberText } from './numberText';

type StyledInputProps = React.ComponentProps<typeof StyledInput>;

interface NumberInputProps extends Omit<StyledInputProps, 'type' | 'value' | 'onChange' | 'inputMode'> {
  value: number;
  onValue: (value: number) => void;
  /** Whole numbers only: players, shuttles. */
  integer?: boolean;
}

/**
 * A number field that can be emptied while typing. The form always holds a number (0 while it is empty),
 * but the field shows what was typed, so clearing it does not leave a 0 in the way.
 */
export const NumberInput: React.FC<NumberInputProps> = ({
  value,
  onValue,
  integer = false,
  onBlur,
  className = '',
  ...props
}) => {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <StyledInput
      {...props}
      type="number"
      inputMode={integer ? 'numeric' : 'decimal'}
      value={shownNumberText(typed, value, integer)}
      onChange={(e) => {
        setTyped(e.target.value);
        onValue(numberFromText(e.target.value, integer));
      }}
      onBlur={(e) => {
        setTyped(null);
        onBlur?.(e);
      }}
      className={`font-mono ${className}`}
    />
  );
};
