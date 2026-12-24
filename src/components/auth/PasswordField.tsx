import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { IconButton } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';

type PasswordFieldProps = Omit<React.ComponentProps<typeof StyledInput>, 'type' | 'icon' | 'suffixText'>;

/** Password input the person can reveal, so a typo does not cost them a failed attempt. */
export const PasswordField: React.FC<PasswordFieldProps> = ({ className = '', ...props }) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <StyledInput {...props} type={shown ? 'text' : 'password'} className={`pr-12! ${className}`} />
      {/* Sits on the input itself: one 19px label line plus the 6px gap down. */}
      <span className={`absolute right-0 ${props.label ? 'top-[1.5625rem]' : 'top-0'} h-11 sm:h-10 flex items-center`}>
        <IconButton
          label={shown ? 'Hide password' : 'Show password'}
          size="sm"
          aria-pressed={shown}
          disabled={props.disabled}
          onClick={() => setShown((v) => !v)}
          className="hover:bg-transparent! sm:mr-1"
        >
          {shown ? <EyeOff /> : <Eye />}
        </IconButton>
      </span>
    </div>
  );
};
