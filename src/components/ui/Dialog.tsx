import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { backdropClose } from '../../utils/backdropClose';
import { IconButton } from './Button';
import { SPRING } from './motion';

const COMPACT_QUERY = '(max-width: 639px)';

function useIsCompact(): boolean {
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches
  );
  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return compact;
}

let scrollLocks = 0;

/** Holds the page still behind a dialog. Counted, so stacked dialogs release it only once. */
function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    if (scrollLocks === 0) {
      const gutter = window.innerWidth - root.clientWidth;
      root.style.overflow = 'hidden';
      if (gutter > 0) root.style.paddingRight = `${gutter}px`;
    }
    scrollLocks += 1;
    return () => {
      scrollLocks -= 1;
      if (scrollLocks === 0) {
        root.style.overflow = '';
        root.style.paddingRight = '';
      }
    };
  }, [active]);
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

const WIDTH = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-xl',
  xl: 'sm:max-w-2xl',
};

interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name when the dialog has no visible title. */
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  size?: keyof typeof WIDTH;
  /** Only for a dialog opened from inside another layer; the default sits above the app chrome. */
  zClassName?: string;
  className?: string;
  children: React.ReactNode;
}

const DialogPanel: React.FC<Omit<DialogProps, 'open'>> = ({
  onClose,
  label,
  labelledBy,
  describedBy,
  size = 'md',
  zClassName = 'z-50',
  className = '',
  children,
}) => {
  const compact = useIsCompact();
  const dragControls = useDragControls();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useScrollLock(true);

  // Focus moves in on open and returns to whatever opened the dialog.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    return () => {
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const trapTab = (e: React.KeyboardEvent) => {
    const panel = panelRef.current;
    // Dropdowns opened from the dialog live in their own portal and keep their own keys.
    if (e.key !== 'Tab' || !panel || !panel.contains(e.target as Node)) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.tabIndex >= 0 && el.offsetParent !== null
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const current = document.activeElement;
    if (e.shiftKey && (current === first || current === panel)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && current === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const hidden = compact ? { y: '100%' } : { opacity: 0, scale: 0.96, y: 12 };
  return (
    <div className={`fixed inset-0 ${zClassName}`} onKeyDown={trapTab}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        aria-hidden="true"
        className="absolute inset-0 bg-[#07130e]/50 dark:bg-black/65"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        {...backdropClose(onClose)}
        className="absolute inset-0 flex items-end sm:items-center justify-center sm:p-6 overflow-hidden"
      >
        <motion.div
          ref={panelRef}
          tabIndex={-1}
          initial={hidden}
          animate={compact ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
          exit={{ ...hidden, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
          transition={SPRING.sheet}
          drag={compact ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 1 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 110 || info.velocity.y > 600) onClose();
          }}
          onClick={(e) => e.stopPropagation()}
          className={`relative w-full ${WIDTH[size]} max-h-[92dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-[0_-8px_40px_rgba(6,24,17,0.18)] sm:shadow-[0_24px_64px_-12px_rgba(6,24,17,0.35)] dark:ring-1 dark:ring-white/8 focus:outline-none ${className}`}
        >
          <div
            className="sm:hidden shrink-0 flex justify-center pt-2.5 pb-1.5 touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => dragControls.start(e)}
            aria-hidden="true"
          >
            <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
          </div>
          {children}
        </motion.div>
      </div>
    </div>
  );
};

/**
 * The one dialog shell: a sheet that can be dragged away on phones, a centred card from `sm` up.
 * Compose it from DialogHeader, DialogBody and DialogFooter; use Modal for the common case.
 */
export const Dialog: React.FC<DialogProps> = ({ open, ...panel }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>{open && <DialogPanel key="dialog" {...panel} />}</AnimatePresence>,
    document.body
  );
};

interface DialogHeaderProps {
  title: React.ReactNode;
  titleId?: string;
  description?: React.ReactNode;
  descriptionId?: string;
  icon?: React.ReactNode;
  tone?: 'brand' | 'warning' | 'danger';
  onClose?: () => void;
  closeLabel?: string;
}

const ICON_TONES = {
  brand: 'bg-emerald-100/80 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300',
  warning: 'bg-amber-100/80 dark:bg-amber-400/12 text-amber-700 dark:text-amber-300',
  danger: 'bg-rose-100/80 dark:bg-rose-400/12 text-rose-700 dark:text-rose-300',
};

export const DialogHeader: React.FC<DialogHeaderProps> = ({
  title,
  titleId,
  description,
  descriptionId,
  icon,
  tone = 'brand',
  onClose,
  closeLabel = 'Close dialog',
}) => (
  <div className="shrink-0 pl-5 pr-3 sm:pl-6 sm:pr-4 pt-1.5 sm:pt-5 pb-3 flex items-start justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      {icon && (
        <span
          className={`size-10 rounded-xl flex items-center justify-center shrink-0 [&_svg]:size-5 ${ICON_TONES[tone]}`}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 pt-1 sm:pt-0">
        <h2 id={titleId} className="text-lg font-bold text-slate-900 dark:text-white font-display break-words">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {description}
          </p>
        )}
      </div>
    </div>
    {onClose && (
      <IconButton label={closeLabel} onClick={onClose} size="sm" className="-mt-0.5">
        <X />
      </IconButton>
    )}
  </div>
);

interface DialogBodyProps {
  className?: string;
  /** For a dialog with tabs: a new value starts the body from the top again. */
  scrollKey?: string;
  children: React.ReactNode;
}

export const DialogBody: React.FC<DialogBodyProps> = ({ className = '', scrollKey, children }) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [scrollKey]);
  return (
    <div
      ref={bodyRef}
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 pt-1 pb-5 space-y-4 ${className}`}
    >
      {children}
    </div>
  );
};

/** Actions sit on the trailing edge; on phones they share the full width with the primary last. */
export const DialogFooter: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className = '',
  children,
}) => (
  <div
    className={`shrink-0 px-5 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/70 dark:border-white/6 max-sm:[&>button]:flex-1 ${className}`}
  >
    {children}
  </div>
);
