import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { EASE_OUT } from './motion';

interface TabPanelProps {
  /** The selected tab. */
  id: string;
  className?: string;
  children: React.ReactNode;
}

/** What a tab shows. It rises in when the tab changes, and stays still when the page itself first opens. */
export const TabPanel: React.FC<TabPanelProps> = ({ id, className, children }) => {
  const shownFirst = useRef(id);
  const switched = useRef(false);
  if (id !== shownFirst.current) switched.current = true;
  return (
    <motion.div
      key={id}
      initial={switched.current ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
