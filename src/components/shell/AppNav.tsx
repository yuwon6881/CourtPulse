import React from 'react';
import type { LucideIcon } from 'lucide-react';
import type { ActiveTab } from '../../utils/navigationPersistence';
import { CourtPulseMark } from '../ui/CourtPulseMark';
import { hapticTap } from '../ui/motion';
import { SlidingIndicator } from '../ui/SlidingIndicator';

export interface AppNavItem {
  id: ActiveTab;
  label: string;
  icon: LucideIcon;
  isActive: boolean;
}

interface AppNavProps {
  items: AppNavItem[];
  onSelect: (id: ActiveTab) => void;
}

/** Navigation from 768px up: an icon rail on tablets, a labelled sidebar from 1024px. */
export const AppSidebar: React.FC<AppNavProps & { footer: React.ReactNode }> = ({
  items,
  onSelect,
  footer,
}) => (
  <aside className="hidden md:flex fixed inset-y-0 left-0 z-40 w-20 lg:w-60 flex-col border-r border-slate-900/7 dark:border-white/6 bg-[var(--app-ground)]">
    <a
      href="#sessions"
      aria-label="CourtPulse home"
      onClick={(e) => {
        e.preventDefault();
        onSelect('sessions');
      }}
      className="h-16 flex items-center justify-center lg:justify-start gap-2.5 lg:px-5 shrink-0"
    >
      <CourtPulseMark className="size-9 lg:size-8 shrink-0" />
      <span className="hidden lg:inline text-lg font-bold font-display text-slate-900 dark:text-white">
        CourtPulse
      </span>
    </a>
    <nav aria-label="Primary navigation" className="flex-1 min-h-0 overflow-y-auto px-2 lg:px-3 pt-2">
      <div className="relative space-y-1">
        <SlidingIndicator
          activeKey={items.find((i) => i.isActive)?.id ?? ''}
          className="rounded-xl bg-white dark:bg-slate-800 shadow-[var(--surface-shadow)]"
        />
        {items.map(({ id, label, icon: Icon, isActive }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={isActive ? 'page' : undefined}
            data-indicator={isActive || undefined}
            onClick={(e) => {
              e.preventDefault();
              onSelect(id);
            }}
            className={`relative flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-3 h-15 lg:h-11 lg:px-3 rounded-xl text-3xs lg:text-xs font-semibold transition-colors ${
              isActive
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/4 dark:hover:bg-white/5'
            }`}
          >
            <Icon
              className={`relative size-5 shrink-0 transition-colors ${isActive ? 'text-emerald-600 dark:text-emerald-400' : ''}`}
              strokeWidth={isActive ? 2.25 : 1.9}
            />
            <span className="relative whitespace-nowrap">{label}</span>
          </a>
        ))}
      </div>
    </nav>
    <div className="shrink-0 p-2 lg:p-3">{footer}</div>
  </aside>
);

/** Bottom tab bar below 768px. The active tab gets a tinted pill that slides between icons. */
export const MobileTabBar: React.FC<AppNavProps> = ({ items, onSelect }) => (
  <nav
    aria-label="Mobile navigation"
    className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-slate-900/7 dark:border-white/7 bg-[color-mix(in_oklab,var(--app-ground)_92%,transparent)] backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
  >
    <div className="relative flex items-stretch h-16 px-2">
      <SlidingIndicator
        activeKey={items.find((i) => i.isActive)?.id ?? ''}
        data-testid="mobile-nav-indicator"
        className="rounded-full bg-emerald-600/12 dark:bg-emerald-400/16"
      />
      {items.map(({ id, label, icon: Icon, isActive }) => (
        <button
          key={id}
          type="button"
          aria-current={isActive ? 'page' : undefined}
          onClick={() => {
            if (!isActive) hapticTap();
            onSelect(id);
          }}
          className={`group relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 text-3xs font-semibold cursor-pointer select-none transition-colors ${
            isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <span
            data-indicator={isActive || undefined}
            className="relative flex items-center justify-center w-15 h-8 group-active:scale-90 transition-transform duration-150"
          >
            <Icon className="relative size-[22px]" strokeWidth={isActive ? 2.25 : 1.9} />
          </span>
          <span className="leading-none">{label}</span>
        </button>
      ))}
    </div>
  </nav>
);
