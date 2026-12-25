import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { IconButton } from './Button';

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Trailing actions: one primary at most. */
  actions?: React.ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** Tabs or filters that belong to the whole page, drawn under the title. */
  children?: React.ReactNode;
}

/** The one page title block. Every top-level view starts with it. */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
  onBack,
  backLabel = 'Back',
  children,
}) => (
  <header className="space-y-4">
    <div className="flex items-center justify-between gap-3 min-h-11">
      <div className="flex items-center gap-1 min-w-0">
        {onBack && (
          <IconButton label={backLabel} onClick={onBack} className="-ml-2.5">
            <ArrowLeft />
          </IconButton>
        )}
        <div className="min-w-0">
          {/* A long name, or the narrowest phones, step the title down rather than stack it up */}
          <h1
            className={`font-bold text-slate-900 dark:text-white font-display break-words ${
              typeof title === 'string' && title.length > 22 ? 'text-xl sm:text-2xl' : 'max-[22.5rem]:text-xl text-2xl'
            }`}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
    {children}
  </header>
);

interface SectionHeaderProps {
  title: React.ReactNode;
  count?: number;
  description?: React.ReactNode;
  action?: React.ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}

/** Heading above a group of rows or cards. */
export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  count,
  description,
  action,
  as: Heading = 'h2',
  className = '',
}) => (
  <div className={`flex ${description ? 'items-end' : 'items-center'} justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      <Heading className="text-base font-bold text-slate-900 dark:text-white font-display">
        {title}
        {typeof count === 'number' && (
          <span className="ml-1.5 font-mono font-semibold text-slate-400 dark:text-slate-500">{count}</span>
        )}
      </Heading>
      {description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>}
    </div>
    {action && <div className="shrink-0 flex items-center">{action}</div>}
  </div>
);
