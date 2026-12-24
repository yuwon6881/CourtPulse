import React from 'react';
import { SectionHeader } from './ui/PageHeader';

interface EquipmentSectionProps {
  title: string;
  count?: number;
  /** One quiet action on the trailing edge of the heading. */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** A titled group in the gear locker. Its children bring their own surfaces. */
export const EquipmentSection: React.FC<EquipmentSectionProps> = ({
  title,
  count,
  action,
  className = '',
  children,
}) => (
  <section aria-label={title} className={`space-y-3 min-w-0 ${className}`}>
    <SectionHeader title={title} count={count} action={action} className="min-h-10 sm:min-h-8 items-center!" />
    {children}
  </section>
);
