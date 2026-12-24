import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span aria-hidden="true" className={`skeleton block ${className}`} />
);

/** Stand-in for the current view while a signed-in member's club data arrives. */
export const PageSkeleton: React.FC<{ label?: string }> = ({ label = 'Loading your club' }) => (
  <div role="status" aria-label={label} className="space-y-5">
    <div className="flex items-center justify-between">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-10 w-28 rounded-xl" />
    </div>
    <Skeleton className="h-52 w-full rounded-2xl" />
    {[0, 1, 2].map((i) => (
      <div key={i} className="surface p-4 flex items-center gap-3.5">
        <Skeleton className="w-13 h-15 rounded-xl shrink-0" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    ))}
  </div>
);
