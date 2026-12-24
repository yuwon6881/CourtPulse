import React from 'react';
import { BellRing } from 'lucide-react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface NotificationPromptProps {
  open: boolean;
  ownsAnyClub: boolean;
  onAllow: () => void;
  onLater: () => void;
}

export const NotificationPrompt: React.FC<NotificationPromptProps> = ({ open, ownsAnyClub, onAllow, onLater }) => {
  const reasons: [string, string][] = [
    ['A new session opens', 'Get your spot before it fills up.'],
    ['Costs are final', 'See your exact share as soon as the host works it out.'],
  ];
  if (ownsAnyClub) reasons.push(['Players join, leave or pay', 'Keep up with your club without checking.']);

  return (
    <Modal
      isOpen={open}
      onClose={onLater}
      icon={<BellRing />}
      title="Turn on alerts?"
      description="We'll only let you know when:"
      footer={
        <>
          <Button onClick={onLater}>Not now</Button>
          <Button variant="primary" onClick={onAllow}>
            Turn on alerts
          </Button>
        </>
      }
    >
      <ul className="divide-y divide-slate-200/70 dark:divide-white/6">
        {reasons.map(([title, body]) => (
          <li key={title} className="py-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{body}</p>
          </li>
        ))}
      </ul>
    </Modal>
  );
};
