import React from 'react';
import { Spinner } from './Spinner';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'tonal'
  | 'ghost'
  | 'success'
  | 'destructive'
  | 'danger'
  | 'warning'
  /** Solid white, for the main action on the green court panel. */
  | 'onCourt'
  | 'onCourtQuiet';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon. Sized by the button; replaced by a spinner while `loading`. */
  icon?: React.ReactNode;
  /** Shows a spinner, keeps the label and blocks further presses. */
  loading?: boolean;
  fullWidth?: boolean;
}

const BRAND =
  'text-white bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(5,38,29,0.24)] dark:shadow-none';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: BRAND,
  success: BRAND,
  secondary:
    'text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 ring-1 ring-inset ring-slate-300 dark:ring-white/8 hover:bg-slate-50 dark:hover:bg-slate-700/80 shadow-2xs',
  tonal:
    'text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-400/12 hover:bg-emerald-200/70 dark:hover:bg-emerald-400/20',
  ghost:
    'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/6 dark:hover:bg-white/8',
  warning:
    'text-white bg-amber-600 hover:bg-amber-700 dark:hover:bg-amber-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]',
  destructive:
    'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-400/10 hover:bg-rose-100 dark:hover:bg-rose-400/18',
  danger: 'text-white bg-rose-600 hover:bg-rose-700 dark:hover:bg-rose-500',
  onCourt: 'text-emerald-950 bg-white hover:bg-emerald-50 focus-visible:ring-white/60',
  onCourtQuiet: 'text-white bg-white/14 hover:bg-white/22 focus-visible:ring-white/50',
};

// 44px targets on phones, tighter from `sm` up where a pointer is likely.
const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-10 sm:h-8 px-3 text-xs rounded-lg [&_svg]:size-4 sm:[&_svg]:size-3.5',
  md: 'h-11 sm:h-10 px-4 text-sm sm:text-xs rounded-xl [&_svg]:size-4',
  lg: 'h-12 sm:h-11 px-5 text-sm rounded-xl [&_svg]:size-[18px]',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    type = 'button',
    className = '',
    icon,
    loading = false,
    fullWidth = false,
    disabled,
    children,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap cursor-pointer select-none transition-[background-color,color,box-shadow,transform,opacity] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35 disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 [&_svg]:shrink-0 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
});

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: the button has no visible text. Also used as the tooltip. */
  label: string;
  variant?: 'ghost' | 'secondary' | 'tonal' | 'destructive' | 'onCourtQuiet';
  size?: 'sm' | 'md';
}

/** Square icon-only button. 44px on phones; `sm` tightens to 32px and `md` to 40px from `sm` up. */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = 'ghost', size = 'md', type = 'button', className = '', children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      {...props}
      className={`relative inline-flex items-center justify-center shrink-0 cursor-pointer select-none transition-[background-color,color,transform,opacity] duration-150 active:scale-92 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35 disabled:opacity-40 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${
        size === 'sm'
          ? 'size-11 sm:size-8 rounded-xl sm:rounded-lg [&_svg]:size-[18px] sm:[&_svg]:size-4'
          : 'size-11 sm:size-10 rounded-xl [&_svg]:size-5'
      } ${className}`}
    >
      {children}
    </button>
  );
});
