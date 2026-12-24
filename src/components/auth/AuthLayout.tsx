import React from 'react';
import { motion } from 'motion/react';
import { CourtLines } from '../ui/CourtLines';
import { CourtPulseMark } from '../ui/CourtPulseMark';
import { EASE_OUT } from '../ui/motion';
import { ThemeToggleButton } from '../ui/ThemeToggleButton';

const BARE_TOGGLE =
  'size-11! rounded-full! border-transparent! bg-transparent! shadow-none! [&_svg]:size-5!';

interface AuthLayoutProps {
  /** What the court panel says: the app for a new visitor, the session for an invited one. */
  panel: React.ReactNode;
  /** Draw the court in on arrival. Off when the previous screen already showed the same panel. */
  animateCourt?: boolean;
  /** Room under the content for a bar fixed to the bottom of a phone screen. */
  hasStickyBar?: boolean;
  children: React.ReactNode;
}

/**
 * Every signed-out screen: a court panel beside the work from 1024px, above it on smaller screens.
 * The court is turned on its side for the tall desktop panel so it always reads as a real court, and
 * the panel's text starts just inside the singles sideline (the 11cqw padding).
 */
export const AuthLayout: React.FC<AuthLayoutProps> = ({
  panel,
  animateCourt = true,
  hasStickyBar = false,
  children,
}) => (
  <div className="min-h-dvh flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] text-slate-900 dark:text-slate-100">
    <div className="lg:p-3 lg:sticky lg:top-0 lg:h-dvh">
      <section className="relative isolate overflow-hidden bg-court text-white rounded-b-3xl lg:rounded-3xl lg:h-full flex flex-col pt-[env(safe-area-inset-top)] lg:[container-type:size]">
        <CourtLines
          animated={animateCourt}
          className="lg:hidden absolute inset-0 -z-10 w-full h-full text-white/16"
        />
        <div className="hidden lg:block absolute -z-10 top-1/2 left-1/2 w-[100cqh] h-[100cqw] -translate-x-1/2 -translate-y-1/2 rotate-90">
          <CourtLines animated={animateCourt} className="w-full h-full text-white/16" />
        </div>

        <div className="flex items-center justify-between gap-3 pl-5 pr-3 sm:px-8 lg:px-[11cqw] pt-3 lg:pt-7">
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <CourtPulseMark className="size-9 shrink-0 rounded-[26%] ring-1 ring-white/25" />
            <span className="text-lg font-bold font-display">CourtPulse</span>
          </span>
          <span className="lg:hidden">
            <ThemeToggleButton className={`${BARE_TOGGLE} hover:bg-white/12! [&_svg]:text-white!`} />
          </span>
        </div>
        {panel}
      </section>
    </div>

    <main
      className={`relative flex-1 flex flex-col items-center lg:justify-center px-5 sm:px-8 pt-7 sm:pt-10 lg:py-16 ${
        hasStickyBar
          ? 'pb-[calc(7rem+env(safe-area-inset-bottom))]'
          : 'pb-[max(2rem,env(safe-area-inset-bottom))]'
      }`}
    >
      <span className="hidden lg:block absolute top-5 right-5">
        <ThemeToggleButton className={`${BARE_TOGGLE} hover:bg-slate-900/6! dark:hover:bg-white/8!`} />
      </span>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: EASE_OUT }}
        className="w-full max-w-md"
      >
        {children}
      </motion.div>
    </main>
  </div>
);

/** Panel copy when nobody has invited the visitor to anything: what the app does for a player. */
export const BrandPanel: React.FC = () => (
  <div className="px-5 sm:px-8 lg:px-[11cqw] pt-9 pb-8 sm:pt-12 sm:pb-10 lg:mt-auto lg:pb-10">
    <p className="text-2xl sm:text-3xl lg:text-4xl xl:text-5xl font-bold font-display max-w-[15ch] sm:max-w-md lg:max-w-[13ch] text-balance">
      Know when you play, who&apos;s in and what you owe.
    </p>
  </div>
);

interface AuthHeadingProps {
  title: React.ReactNode;
  children?: React.ReactNode;
}

export const AuthHeading: React.FC<AuthHeadingProps> = ({ title, children }) => (
  <div className="space-y-1.5">
    <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">{title}</h1>
    {children && (
      <p className="text-sm text-slate-600 dark:text-slate-400 text-pretty break-words">{children}</p>
    )}
  </div>
);
