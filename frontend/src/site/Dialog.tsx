import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Native modal dialog: the browser handles focus, Escape and everything behind it. */
export function Dialog({
  label,
  onClose,
  className = '',
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    document.documentElement.classList.add('is-locked');
    return () => {
      document.documentElement.classList.remove('is-locked');
      el?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`sheet ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet__body">
        <button type="button" className="sheet__close" onClick={onClose} aria-label="Close">
          <X size={22} aria-hidden="true" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
