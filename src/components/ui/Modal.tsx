import React, { useId } from 'react';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from './Dialog';

interface ModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  tone?: 'brand' | 'warning' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
}

/**
 * Titled dialog with a scrolling body and an action row.
 * Passing `onSubmit` wraps body and footer in a form so Enter submits.
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  title,
  description,
  icon,
  tone,
  size = 'md',
  onClose,
  children,
  footer,
  onSubmit,
}) => {
  const titleId = useId();
  const descriptionId = useId();

  const body = (
    <>
      <DialogBody>{children}</DialogBody>
      {footer && <DialogFooter>{footer}</DialogFooter>}
    </>
  );

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size={size}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
    >
      <DialogHeader
        title={title}
        titleId={titleId}
        description={description}
        descriptionId={descriptionId}
        icon={icon}
        tone={tone}
        onClose={onClose}
      />
      {onSubmit ? (
        <form onSubmit={onSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          {body}
        </form>
      ) : (
        body
      )}
    </Dialog>
  );
};
