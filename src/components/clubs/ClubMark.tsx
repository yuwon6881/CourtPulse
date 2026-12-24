import React from 'react';
import type { Club } from '../../types';
import { avatarToneFor, initialsFor } from '../../utils/avatar';
import { CourtLines } from '../ui/CourtLines';

const SIZE = {
  sm: 'size-10 rounded-xl text-xs',
  md: 'size-12 rounded-xl text-sm',
  lg: 'size-16 rounded-2xl text-xl',
};

/** A club's face: a square court tile in its own tint, so clubs never read as people. */
export const ClubMark: React.FC<{
  club: Pick<Club, 'id' | 'name'>;
  size?: keyof typeof SIZE;
  className?: string;
}> = ({ club, size = 'md', className = '' }) => (
  <span
    aria-hidden="true"
    className={`relative overflow-hidden inline-flex items-center justify-center shrink-0 select-none font-bold font-display ${SIZE[size]} avatar-tone-${avatarToneFor(club.id)} ${className}`}
  >
    <CourtLines className="absolute inset-0 w-full h-full opacity-30" />
    <span className="relative">{initialsFor(club.name)}</span>
  </span>
);
