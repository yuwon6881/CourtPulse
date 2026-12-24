import React from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Session } from '../../types';
import { getSessionDateDisplay } from '../../utils/badmintonLogic';
import { Button, IconButton } from '../ui/Button';
import { StyledSelect } from '../ui/FormControls';

interface SessionToolbarProps {
  session: Session;
  /** Oldest first, so the left arrow always goes back in time. */
  sessions: Session[];
  onSelect: (sessionId: string) => void;
  onBack?: () => void;
}

/** Back to the list, and a way to step through sessions without going back. */
export const SessionToolbar: React.FC<SessionToolbarProps> = ({ session, sessions, onSelect, onBack }) => {
  const at = sessions.findIndex((s) => s.id === session.id);
  const previous = at > 0 ? sessions[at - 1] : null;
  const next = at >= 0 && at < sessions.length - 1 ? sessions[at + 1] : null;

  return (
    <div className="flex items-center justify-between gap-3">
      {onBack && (
        <Button variant="ghost" icon={<ArrowLeft />} onClick={onBack} className="-ml-3 shrink-0">
          Sessions
        </Button>
      )}
      {sessions.length > 1 && (
        <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-initial justify-end">
          <IconButton
            label="Previous session"
            size="sm"
            disabled={!previous}
            onClick={() => previous && onSelect(previous.id)}
            className="max-sm:hidden"
          >
            <ChevronLeft />
          </IconButton>
          <div className="w-full max-w-56 sm:w-64 sm:max-w-none min-w-0">
            <StyledSelect
              aria-label="Switch session"
              value={session.id}
              onChange={(e) => onSelect(e.target.value)}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {getSessionDateDisplay(s.sessionDate).compactLabel}, {s.title}
                </option>
              ))}
            </StyledSelect>
          </div>
          <IconButton
            label="Next session"
            size="sm"
            disabled={!next}
            onClick={() => next && onSelect(next.id)}
            className="max-sm:hidden"
          >
            <ChevronRight />
          </IconButton>
        </div>
      )}
    </div>
  );
};
