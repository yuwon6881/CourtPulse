import React, { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { EASE_OUT } from './motion';

interface NumberTickerProps {
  value: number;
  format?: (value: number) => string;
  className?: string;
}

/** A figure that rolls to its new value when it changes. Assistive tech only ever hears the final value. */
export const NumberTicker: React.FC<NumberTickerProps> = ({
  value,
  format = (n) => String(Math.round(n)),
  className = '',
}) => {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useEffect(() => {
    if (shownRef.current === value) return;
    if (reduceMotion) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const controls = animate(shownRef.current, value, {
      duration: 0.55,
      ease: EASE_OUT,
      onUpdate: (latest) => {
        shownRef.current = latest;
        setShown(latest);
      },
      onComplete: () => {
        shownRef.current = value;
        setShown(value);
      },
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return (
    <span className={`font-mono tabular-nums ${className}`}>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden="true">{format(shown)}</span>
    </span>
  );
};
