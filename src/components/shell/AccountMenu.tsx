import React, { useRef, useState } from 'react';
import { Briefcase, ChevronsUpDown, LogOut, Moon, Settings, Sun, User as UserIcon } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { PermissionTier } from '../../types';
import { useDismissOnOutside } from '../../utils/useDismissOnOutside';
import { useTheme, type ThemeMode } from '../../utils/theme';
import { Avatar } from '../ui/Avatar';
import { Dialog, DialogBody } from '../ui/Dialog';
import { SegmentedControl } from '../ui/FormControls';
import { EASE_OUT } from '../ui/motion';

export interface DevPersonaOption {
  id: string;
  name: string;
  roleLabel: string;
  isCurrent: boolean;
  onSelect: () => void;
}

interface AccountMenuProps {
  /** `sheet` is the phone header avatar; `popover` is the sidebar footer. */
  placement: 'sheet' | 'popover';
  player: { id: string; name: string; playerTag: string };
  roleLabel: string;
  tierOptions: { value: PermissionTier; label: string }[];
  tier: PermissionTier;
  onSetTier: (tier: PermissionTier) => void;
  onOpenProfile: () => void;
  onOpenGear: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  /** Local development only. */
  devPersonas?: DevPersonaOption[];
}

const ITEM =
  'w-full h-12 sm:h-10 px-3 rounded-xl flex items-center gap-3 text-sm sm:text-xs font-semibold text-left cursor-pointer transition-colors active:scale-[0.99] [&_svg]:size-[18px] [&_svg]:shrink-0';
const ITEM_NEUTRAL = `${ITEM} text-slate-800 dark:text-slate-100 hover:bg-slate-900/5 dark:hover:bg-white/7 [&_svg]:text-slate-500 dark:[&_svg]:text-slate-400`;

const MenuContent: React.FC<Omit<AccountMenuProps, 'placement'> & { close: () => void }> = ({
  player,
  roleLabel,
  tierOptions,
  tier,
  onSetTier,
  onOpenProfile,
  onOpenGear,
  onOpenSettings,
  onSignOut,
  devPersonas = [],
  close,
}) => {
  const { theme, setTheme } = useTheme();
  const run = (action: () => void) => () => {
    close();
    action();
  };
  return (
    <div role="menu" aria-label="Account" className="space-y-3">
      <div className="flex items-center gap-3 px-1">
        <Avatar name={player.name} seed={player.id} />
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{player.name}</p>
          <p className="text-2xs text-slate-500 dark:text-slate-400 truncate">
            {player.playerTag}, {roleLabel}
          </p>
        </div>
      </div>
      <div className="space-y-0.5">
        <button type="button" role="menuitem" onClick={run(onOpenProfile)} className={ITEM_NEUTRAL}>
          <UserIcon />
          Profile
        </button>
        <button type="button" role="menuitem" onClick={run(onOpenGear)} className={ITEM_NEUTRAL}>
          <Briefcase />
          Gear locker
        </button>
        <button type="button" role="menuitem" onClick={run(onOpenSettings)} className={ITEM_NEUTRAL}>
          <Settings />
          Settings
        </button>
      </div>
      {tierOptions.length > 1 && (
        <div className="space-y-1.5 px-1">
          <p className="text-2xs font-semibold text-slate-500 dark:text-slate-400">View as</p>
          <SegmentedControl fullWidth options={tierOptions} value={tier} onChange={(v) => run(() => onSetTier(v))()} />
        </div>
      )}
      <div className="space-y-1.5 px-1">
        <p className="text-2xs font-semibold text-slate-500 dark:text-slate-400">Theme</p>
        <SegmentedControl<ThemeMode>
          fullWidth
          options={[
            { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun className="size-4" />Light</span> },
            { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon className="size-4" />Dark</span> },
          ]}
          value={theme}
          onChange={setTheme}
        />
      </div>
      {devPersonas.length > 0 && (
        <div className="space-y-0.5">
          <p className="px-1 pb-1 text-2xs font-semibold text-slate-500 dark:text-slate-400">Switch dev persona</p>
          {devPersonas.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              onClick={run(p.onSelect)}
              className={`w-full h-9 px-3 rounded-lg flex items-center justify-between gap-2 text-xs cursor-pointer ${
                p.isCurrent
                  ? 'bg-emerald-100/70 dark:bg-emerald-400/12 text-emerald-900 dark:text-emerald-200 font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/7'
              }`}
            >
              <span className="truncate">{p.name}</span>
              <span className="text-2xs text-slate-500 dark:text-slate-400">{p.roleLabel}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={run(onSignOut)}
        className={`${ITEM} text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-400/10`}
      >
        <LogOut />
        Sign out
      </button>
    </div>
  );
};

export const AccountMenu: React.FC<AccountMenuProps> = ({ placement, ...content }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const close = () => setOpen(false);
  useDismissOnOutside(open && placement === 'popover', containerRef, close);
  const { player, roleLabel } = content;
  const trigger = {
    type: 'button' as const,
    onClick: () => setOpen((prev) => !prev),
    'aria-label': `Account menu for ${player.name}`,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
  };

  if (placement === 'sheet') {
    return (
      <>
        <button
          {...trigger}
          className="size-11 -mr-1 rounded-full flex items-center justify-center cursor-pointer active:scale-94 transition-transform"
        >
          <Avatar name={player.name} seed={player.id} className="size-9!" />
        </button>
        <Dialog open={open} onClose={close} label="Account menu">
          <DialogBody className="pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <MenuContent {...content} close={close} />
          </DialogBody>
        </Dialog>
      </>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        {...trigger}
        className="w-full flex items-center justify-center lg:justify-start gap-2.5 p-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/6 transition-colors cursor-pointer text-left"
      >
        <Avatar name={player.name} seed={player.id} size="sm" className="size-9!" />
        <span className="hidden lg:block min-w-0 flex-1">
          <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">{player.name}</span>
          <span className="block text-2xs text-slate-500 dark:text-slate-400 truncate">{roleLabel}</span>
        </span>
        <ChevronsUpDown className="hidden lg:block size-4 text-slate-400 shrink-0" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="absolute bottom-full left-0 mb-2 w-72 origin-bottom-left p-3 rounded-2xl bg-white dark:bg-slate-900 shadow-[0_24px_64px_-12px_rgba(6,24,17,0.35),0_0_0_1px_rgba(12,32,24,0.06)] dark:ring-1 dark:ring-white/10 max-h-[calc(100dvh-6rem)] overflow-y-auto"
          >
            <MenuContent {...content} close={close} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
