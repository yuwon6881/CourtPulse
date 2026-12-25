import { holdPageScroll } from '../../utils/holdPageScroll';

interface ChoiceChipsProps<T extends string | number> {
  /** Accessible name of the group. */
  label: string;
  options: { value: T; label: string; count?: number }[];
  /** The selected value, or null when the current value is none of the presets. */
  value: T | null;
  onChange: (value: T) => void;
  /** Chips share the row equally. */
  fill?: boolean;
  className?: string;
}

/** Quick presets under a field, or a filter that narrows the list below it. 40px on phones. */
export function ChoiceChips<T extends string | number>({
  label,
  options,
  value,
  onChange,
  fill = false,
  className = '',
}: ChoiceChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={(e) => {
              holdPageScroll(e.currentTarget);
              onChange(option.value);
            }}
            className={`h-10 sm:h-8 rounded-lg text-xs font-semibold font-mono whitespace-nowrap cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35 ${
              fill ? 'flex-1 px-1.5' : 'px-3'
            } ${
              selected
                ? 'bg-emerald-100 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
            }`}
          >
            {option.label}
            {typeof option.count === 'number' && <span className="ml-1.5 text-2xs opacity-75">{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
