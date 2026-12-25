import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { avatarToneFor, initialsFor } from '../../utils/avatar';
import { SPRING } from './motion';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE: Record<AvatarSize, string> = {
  xs: 'size-6 text-[0.625rem]',
  sm: 'size-8 text-3xs',
  md: 'size-10 text-xs',
  lg: 'size-14 text-base',
  xl: 'size-20 text-2xl',
};

interface AvatarProps {
  name: string;
  /** Stable id for the tint, so a renamed player keeps their colour. Falls back to the name. */
  seed?: string;
  size?: AvatarSize;
  className?: string;
}

/** Decorative initials disc: the player's name must be readable next to it (or in a label). */
export const Avatar: React.FC<AvatarProps> = ({ name, seed, size = 'md', className = '' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-center justify-center shrink-0 rounded-full font-bold tracking-normal select-none ${SIZE[size]} avatar-tone-${avatarToneFor(seed || name)} ${className}`}
  >
    {initialsFor(name)}
  </span>
);

interface AvatarStackProps {
  people: { id: string; name: string }[];
  max?: number;
  size?: 'xs' | 'sm';
  /** Ring colour class matching the surface behind the stack. */
  ringClassName?: string;
  className?: string;
}

/** Overlapping faces for "who is in". New arrivals pop in; the rest collapse into +N. */
export const AvatarStack: React.FC<AvatarStackProps> = ({
  people,
  max = 5,
  size = 'sm',
  ringClassName = 'ring-white dark:ring-slate-900',
  className = '',
}) => {
  const shown = people.length > max ? people.slice(0, max - 1) : people;
  const hidden = people.length - shown.length;
  if (people.length === 0) return null;
  return (
    <span
      role="img"
      aria-label={people.map((p) => p.name).join(', ')}
      title={people.map((p) => p.name).join(', ')}
      className={`inline-flex items-center ${size === 'xs' ? '-space-x-1.5' : '-space-x-2'} ${className}`}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {shown.map((p) => (
          <motion.span
            key={p.id}
            layout
            // Only when the faces change: otherwise they drift off their card whenever the page reflows.
            layoutDependency={shown.map((x) => x.id).join()}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={SPRING.pop}
            className="inline-flex"
          >
            <Avatar name={p.name} seed={p.id} size={size} className={`ring-2 ${ringClassName}`} />
          </motion.span>
        ))}
      </AnimatePresence>
      {hidden > 0 && (
        <span
          aria-hidden="true"
          className={`relative inline-flex items-center justify-center rounded-full font-bold ring-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 ${SIZE[size]} ${ringClassName}`}
        >
          +{hidden}
        </span>
      )}
    </span>
  );
};
