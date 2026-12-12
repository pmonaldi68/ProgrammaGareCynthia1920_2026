import React, { useEffect, useLayoutEffect, useRef } from 'react';

interface NativeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  className?: string;
  closeOnBackdropClick?: boolean;
  children: React.ReactNode;
}

/**
 * Wrapper accessibile basato sull'elemento HTML nativo <dialog> + showModal()
 * (Baseline Widely Available: Top Layer nativo, focus trap, inert sullo sfondo, tasto Esc e ::backdrop).
 */
export const NativeDialog: React.FC<NativeDialogProps> = ({
  isOpen,
  onClose,
  id,
  ariaLabel,
  ariaLabelledBy,
  className = '',
  closeOnBackdropClick = true,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignora se il dialog è già stato promosso nel Top Layer
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) {
        dialog.close();
      }
    };
  }, []);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      id={id}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`modern-dialog ${className}`.trim()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (closeOnBackdropClick && e.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      {children}
    </dialog>
  );
};
