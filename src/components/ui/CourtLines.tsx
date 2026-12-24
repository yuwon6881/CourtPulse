import React from 'react';

/**
 * A badminton court seen from above, to scale (13.4 m x 6.1 m, 1 unit = 1 cm): doubles boundary,
 * singles sidelines 46 cm in, short service lines 198 cm from the net, doubles long service lines
 * 76 cm from the back, centre lines and the net. Decorative; colour comes from `currentColor`.
 */
const LINES = [
  'M4 4H1336V606H4Z',
  'M4 50H1336',
  'M4 560H1336',
  'M472 4V606',
  'M868 4V606',
  'M80 4V606',
  'M1260 4V606',
  'M4 305H472',
  'M868 305H1336',
];

export const CourtLines: React.FC<{ className?: string; animated?: boolean }> = ({
  className = '',
  animated = false,
}) => (
  <svg
    viewBox="0 0 1340 610"
    preserveAspectRatio="xMidYMid slice"
    fill="none"
    aria-hidden="true"
    focusable="false"
    className={`pointer-events-none ${className}`}
  >
    {LINES.map((d, i) => (
      <path
        key={d}
        d={d}
        pathLength={1}
        stroke="currentColor"
        strokeWidth={6}
        style={
          animated
            ? {
                strokeDasharray: 1,
                animation: `court-draw 900ms cubic-bezier(0.16, 1, 0.3, 1) ${i * 45}ms both`,
              }
            : undefined
        }
      />
    ))}
    <path d="M670 0V610" stroke="currentColor" strokeWidth={5} strokeDasharray="14 12" />
  </svg>
);
