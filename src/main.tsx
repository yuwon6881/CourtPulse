import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.tsx';
import { Button } from './components/ui/Button';
import { CourtPulseMark } from './components/ui/CourtPulseMark';
import './index.css';
import { purgeDevLeftoversOutsideDev } from './utils/localData';
import { initializeTheme } from './utils/theme';

// Production never uses the demo state or the dev persona; drop any leftovers from older builds.
purgeDevLeftoversOutsideDev(Boolean(import.meta.env.DEV));
// Ensure the persisted theme is applied synchronously before first React paint.
initializeTheme();

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(err: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message:
        err instanceof Error ? err.message : 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-5">
          <div role="alert" className="surface max-w-md w-full p-6 sm:p-8">
            <CourtPulseMark className="size-12" />
            <h1 className="mt-5 text-2xl font-bold text-slate-900 dark:text-white font-display">
              CourtPulse stopped working
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 text-pretty">
              Reload to pick up where you left off. If it keeps happening, send this to your club&apos;s host:
            </p>
            <p className="inset-panel mt-4 px-3.5 py-3 text-xs text-slate-700 dark:text-slate-300 break-words select-text">
              {this.state.message}
            </p>
            <Button
              variant="primary"
              size="lg"
              fullWidth
              className="mt-5"
              onClick={() => window.location.reload()}
            >
              Reload CourtPulse
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </RootErrorBoundary>
);
