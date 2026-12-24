import React from 'react';
import { motion } from 'motion/react';
import { CourtLines } from './CourtLines';
import { EASE_OUT } from './motion';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  /** What will appear here, or what to do next. One sentence. */
  children?: React.ReactNode;
  action?: React.ReactNode;
  /** `inline` sits inside an existing card; `page` is its own surface with court lines. */
  size?: 'inline' | 'page';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  children,
  action,
  size = 'page',
  className = '',
}) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.32, ease: EASE_OUT }}
    className={`relative overflow-hidden text-center flex flex-col items-center ${
      size === 'page' ? 'surface px-6 py-12 sm:py-16' : 'px-4 py-8'
    } ${className}`}
  >
    {size === 'page' && (
      <CourtLines className="absolute inset-0 w-full h-full text-emerald-700/8 dark:text-emerald-300/7" />
    )}
    {icon && (
      <span className="relative inline-flex items-center justify-center size-12 rounded-2xl bg-emerald-100/80 dark:bg-emerald-400/12 text-emerald-700 dark:text-emerald-300 mb-3.5 [&_svg]:size-6">
        {icon}
      </span>
    )}
    <p className="relative text-base font-bold text-slate-900 dark:text-white font-display">{title}</p>
    {children && (
      <div className="relative text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-sm text-pretty">{children}</div>
    )}
    {action && <div className="relative mt-4">{action}</div>}
  </motion.div>
);
