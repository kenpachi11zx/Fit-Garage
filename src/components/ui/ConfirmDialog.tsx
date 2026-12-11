import { Modal } from './Modal.tsx';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm Delete',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="md">
      <p className="text-sm text-[#D4D4D8] leading-relaxed mb-6">{description}</p>
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-medium text-[#D4D4D8] bg-[#101010] border border-[#292929] rounded-lg hover:bg-[#1C1C1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-semibold text-[#F5F5F5] bg-[#E50914] rounded-lg hover:bg-[#FF252F] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
