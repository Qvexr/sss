interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = 'delete',
  cancelLabel = 'cancel',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#281a45]/45 p-4"
    >
      <div className="w-full max-w-sm bunny-shell p-2.5">
        <div className="bunny-inner p-6">
          <h2 id="confirm-dialog-title" className="font-display text-xl font-semibold text-[#b45ec9]">
            {title}
          </h2>
          <p className="mt-2 text-sm font-semibold text-[#6a569e] leading-relaxed">{description}</p>
          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="bunny-pill-plain px-4 py-2 text-sm font-semibold"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="bunny-pill-solid px-4 py-2 text-sm font-semibold"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
