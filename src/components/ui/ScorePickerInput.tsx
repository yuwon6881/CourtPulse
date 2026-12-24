import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';

export interface ScorePickerInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  ariaLabel: string;
  headerLabel: string;
  min?: number;
  max?: number;
  targetPoints?: number;
  hasError?: boolean;
  isWinning?: boolean;
}

interface PopoverCoords {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
  placement: 'below' | 'above';
}

const POPOVER_WIDTH = 276;
const POPOVER_GAP = 8;
const POPOVER_MARGIN = 12;
const POPOVER_MAX_HEIGHT = 320;

function computeCenteredPopoverCoords(trigger: HTMLElement): PopoverCoords {
  const rect = trigger.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const width = Math.min(POPOVER_WIDTH, viewportW - POPOVER_MARGIN * 2);

  const centeredLeft = rect.left + rect.width / 2 - width / 2;
  const left = Math.max(
    POPOVER_MARGIN,
    Math.min(centeredLeft, viewportW - width - POPOVER_MARGIN)
  );

  const spaceBelow = viewportH - rect.bottom - POPOVER_GAP - POPOVER_MARGIN;
  const spaceAbove = rect.top - POPOVER_GAP - POPOVER_MARGIN;
  const placement: 'below' | 'above' =
    spaceBelow >= 220 || spaceBelow >= spaceAbove ? 'below' : 'above';

  const available = placement === 'below' ? spaceBelow : spaceAbove;
  const maxHeight = Math.max(168, Math.min(POPOVER_MAX_HEIGHT, available));

  return {
    left: Math.round(left),
    width: Math.round(width),
    maxHeight: Math.round(maxHeight),
    placement,
    ...(placement === 'below'
      ? { top: Math.round(rect.bottom + POPOVER_GAP) }
      : { bottom: Math.round(viewportH - rect.top + POPOVER_GAP) }),
  };
}

/**
 * Centered, spinner-free numeric score input that opens a floating range-of-numbers
 * dropdown grid on click so users can pick scores in a single tap/click without +/- buttons.
 * Direct keyboard entry and ArrowUp/ArrowDown adjustments remain supported.
 */
export const ScorePickerInput: React.FC<ScorePickerInputProps> = ({
  value,
  onChange,
  ariaLabel,
  headerLabel,
  min = 0,
  max = 30,
  targetPoints,
  hasError = false,
  isWinning = false,
}) => {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const parsedNum = value.trim() === '' ? null : parseInt(value, 10);
  const currentNum =
    parsedNum !== null && !Number.isNaN(parsedNum) ? parsedNum : null;

  const effectiveMax = useMemo(() => {
    const baseMax = Math.max(min, max);
    if (currentNum !== null && currentNum > baseMax) {
      return Math.min(500, currentNum);
    }
    return baseMax;
  }, [min, max, currentNum]);

  const numbers = useMemo(() => {
    const count = Math.max(0, effectiveMax - min + 1);
    return Array.from({ length: count }, (_, idx) => min + idx);
  }, [min, effectiveMax]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    const update = () => {
      if (inputRef.current) {
        setCoords(computeCenteredPopoverCoords(inputRef.current));
      }
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  // Keep the currently selected score scrolled into view when opening longer ranges.
  useEffect(() => {
    if (!open || !coords || !gridRef.current) return;
    const selectedEl = gridRef.current.querySelector<HTMLElement>(
      '[data-selected="true"]'
    );
    selectedEl?.scrollIntoView({ block: 'nearest' });
  }, [open, coords]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        !target ||
        inputRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/[^\d]/g, '');
    if (digitsOnly === '') {
      onChange('');
      return;
    }
    const clamped = Math.min(500, parseInt(digitsOnly, 10));
    onChange(String(clamped));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        const next = Math.max(min, (currentNum ?? 0) - 1);
        onChange(String(next));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.min(500, (currentNum ?? 0) + 1);
      onChange(String(next));
      return;
    }
    if (e.key === 'Enter') {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
    }
  };

  const handleSelectNumber = (num: number) => {
    onChange(String(num));
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        value={value}
        onClick={() => {
          setOpen(true);
          inputRef.current?.select();
        }}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        className={`no-spinner w-full h-20 sm:h-24 px-0 text-center leading-none font-score text-6xl sm:text-7xl rounded-xl bg-white dark:bg-slate-900 ring-1 ring-inset transition-[color,box-shadow] duration-150 cursor-pointer focus:outline-none focus:ring-3 ${
          isWinning ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-white'
        } ${
          hasError
            ? 'ring-rose-400 focus:ring-rose-500/40'
            : open
            ? 'ring-3 ring-emerald-500/40'
            : 'ring-slate-300 dark:ring-white/10 hover:ring-slate-400 dark:hover:ring-white/20 focus:ring-emerald-500/40'
        }`}
      />

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={popoverRef}
                id={listboxId}
                role="listbox"
                aria-label={`${headerLabel} options`}
                initial={{
                  opacity: 0,
                  y: coords.placement === 'below' ? -4 : 4,
                  scale: 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: coords.placement === 'below' ? -4 : 4,
                  scale: 0.98,
                }}
                transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: coords.width,
                  top: coords.top,
                  bottom: coords.bottom,
                  zIndex: 90,
                }}
                className="rounded-2xl bg-white dark:bg-slate-800 shadow-[0_12px_40px_-8px_rgba(6,24,17,0.32),0_0_0_1px_rgba(6,24,17,0.06)] dark:ring-1 dark:ring-white/10 overflow-hidden"
              >
                <p className="px-4 pt-3 pb-1 text-xs font-semibold text-slate-900 dark:text-white">{headerLabel}</p>

                <div
                  ref={gridRef}
                  style={{ maxHeight: Math.max(124, coords.maxHeight - 36) }}
                  className="p-2 overflow-y-auto overscroll-contain grid grid-cols-6 gap-1"
                >
                  {numbers.map((num) => {
                    const isSelected = currentNum === num;
                    const isTarget =
                      !isSelected &&
                      targetPoints !== undefined &&
                      num === targetPoints;
                    return (
                      <button
                        key={num}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-selected={isSelected ? 'true' : undefined}
                        onMouseDown={(e) => {
                          // Prevent input blur flicker before click fires
                          e.preventDefault();
                        }}
                        onClick={() => handleSelectNumber(num)}
                        className={`h-10 sm:h-9 rounded-lg text-sm sm:text-xs font-mono font-semibold flex items-center justify-center transition-colors duration-100 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-600 text-white'
                            : isTarget
                            ? 'bg-emerald-100 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-200/70 dark:hover:bg-emerald-400/25'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/8'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
