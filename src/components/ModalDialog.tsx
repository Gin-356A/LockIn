import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalDialogProps {
  open: boolean;
  title: string;
  description?: string;
  onClose?: () => void;
  preventDismiss?: boolean;
  children: ReactNode;
}

export function ModalDialog({
  open,
  title,
  description,
  onClose,
  preventDismiss = false,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    if (!preventDismiss && onClose) {
      onClose();
    }
  };

  const handleCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    if (preventDismiss) {
      event.preventDefault();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={handleCancel}
      {...({ closedby: preventDismiss ? "none" : "closerequest" } as Record<
        string,
        string
      >)}
      className="m-auto w-[min(92vw,31rem)] rounded-xl border border-line-strong bg-surface p-0 text-ink shadow-[0_24px_60px_-15px_rgba(0,0,0,0.7)]"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <h1
              id={titleId}
              className="text-base font-semibold tracking-[-0.01em] text-ink"
            >
              {title}
            </h1>
            {description ? (
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {description}
              </p>
            ) : null}
          </div>
          {!preventDismiss && onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="rounded-md p-1 text-ink-muted transition hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </dialog>
  );
}
