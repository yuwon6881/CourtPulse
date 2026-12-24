import React from 'react';

/** Small in-button progress mark. Inherits colour and size from its parent. */
export const Spinner: React.FC<{ className?: string }> = ({ className = 'size-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={`animate-spin ${className}`}>
    <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
    <path d="M10 2.5a7.5 7.5 0 0 1 7.5 7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);
