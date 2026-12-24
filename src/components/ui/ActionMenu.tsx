import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { IconButton } from './Button';
import { EASE_OUT } from './motion';

export interface ActionMenuItem {
  label: string;
  /** One short line under the label, for actions whose effect is not obvious. */
  description?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  /** Accessible name of the trigger, e.g. "Actions for Thursday Rotation". */
  label: string;
  items: ActionMenuItem[];
  /** Replaces the default "more" icon. */
  icon?: React.ReactNode;
  size?: 'sm' | 'md';
  variant?: 'ghost' | 'secondary' | 'onCourtQuiet';
  className?: string;
  disabled?: boolean;
}

const MENU_WIDTH = 240;
const EDGE = 12;

interface Placement {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/** The "more" menu for a row or card: everything beyond the one or two actions shown in place. */
export const ActionMenu: React.FC<ActionMenuProps> = ({
  label,
  items,
  icon,
  size = 'sm',
  variant = 'ghost',
  className = '',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom - EDGE;
    const above = rect.top - EDGE;
    const left = Math.min(
      Math.max(EDGE, rect.right - MENU_WIDTH),
      Math.max(EDGE, document.documentElement.clientWidth - MENU_WIDTH - EDGE)
    );
    const wanted = items.length * 48 + 12;
    setPlacement(
      below >= wanted || below >= above
        ? { left, top: rect.bottom + 6, maxHeight: below }
        : { left, bottom: window.innerHeight - rect.top + 6, maxHeight: above }
    );
  }, [items.length]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    // The tail of a scroll that began before the tap must not shut the menu, so it only closes once
    // its button has really moved away from it.
    const opened = triggerRef.current?.getBoundingClientRect();
    const onScroll = () => {
      const now = triggerRef.current?.getBoundingClientRect();
      if (!opened || !now || Math.hypot(now.left - opened.left, now.top - opened.top) > 16) close(false);
    };
    const onResize = () => close(false);
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, close]);

  const focusItem = (step: 1 | -1 | 'first' | 'last') => {
    const nodes = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []
    );
    if (nodes.length === 0) return;
    const at = nodes.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      step === 'first' ? 0 : step === 'last' ? nodes.length - 1 : (at + step + nodes.length) % nodes.length;
    nodes[next].focus({ preventScroll: true });
  };

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      focusItem(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusItem(e.key === 'Home' ? 'first' : 'last');
    }
  };

  if (items.length === 0) return null;

  return (
    <>
      <IconButton
        ref={triggerRef}
        label={label}
        size={size}
        variant={variant}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`${open && variant === 'ghost' ? 'bg-slate-900/6 dark:bg-white/8' : ''} ${className}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        {icon ?? <MoreHorizontal />}
      </IconButton>
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && placement && (
              <motion.div
                ref={(el) => {
                  const first = !menuRef.current && el;
                  menuRef.current = el;
                  if (first) focusItem('first');
                }}
                id={menuId}
                role="menu"
                aria-label={label}
                initial={{ opacity: 0, scale: 0.95, y: placement.top !== undefined ? -4 : 4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
                onKeyDown={onMenuKeyDown}
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: MENU_WIDTH,
                  left: placement.left,
                  top: placement.top,
                  bottom: placement.bottom,
                  maxHeight: placement.maxHeight,
                  transformOrigin: placement.top !== undefined ? 'top right' : 'bottom right',
                }}
                className="fixed z-[90] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 p-1.5 shadow-[0_12px_40px_-8px_rgba(6,24,17,0.32),0_0_0_1px_rgba(6,24,17,0.06)] dark:ring-1 dark:ring-white/10"
              >
                {items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      close();
                      item.onSelect();
                    }}
                    className={`w-full min-h-11 px-3 py-2 rounded-xl flex items-center gap-3 text-left cursor-pointer transition-colors focus:outline-none disabled:cursor-not-allowed disabled:bg-transparent! disabled:[&>svg]:opacity-45 [&_svg]:size-[18px] [&_svg]:shrink-0 ${
                      item.tone === 'danger'
                        ? 'text-rose-700 dark:text-rose-300 hover:bg-rose-50 focus-visible:bg-rose-50 dark:hover:bg-rose-400/12 dark:focus-visible:bg-rose-400/12'
                        : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 focus-visible:bg-slate-100 dark:hover:bg-white/8 dark:focus-visible:bg-white/8 [&_svg]:text-slate-500 dark:[&_svg]:text-slate-400'
                    }`}
                  >
                    {item.icon}
                    <span className="min-w-0">
                      <span className={`block text-sm sm:text-xs font-semibold ${item.disabled ? 'opacity-45' : ''}`}>
                        {item.label}
                      </span>
                      {item.description && (
                        <span className="block text-2xs text-slate-500 dark:text-slate-400">{item.description}</span>
                      )}
                    </span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
