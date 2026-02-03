/**
 * Modal.tsx
 *
 * Reusable modal component with backdrop and center positioning.
 * Precision Studio aesthetic - clean, elevated surfaces.
 */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: string;
  height?: string;
}

function Modal({ isOpen, onClose, title, children, width = '480px', height = 'auto' }: ModalProps) {
  const backdropRef = useRef<HTMLDivElement>(null);

  // Handle ESC key to close modal
  useEffect(() => {
    if (!isOpen) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // Handle clicking outside modal
  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === backdropRef.current) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={handleBackdropClick}
    >
      <div
        className="bg-surface border border-border-strong rounded-sharp shadow-elevated flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-150"
        style={{ width, maxHeight: height === 'auto' ? '85vh' : height }}
      >
        {/* Header */}
        <div className="flex items-center justify-between h-11 px-4 border-b border-border flex-shrink-0">
          <h2 className="text-sm font-medium tracking-tight">{title}</h2>
          <button
            onClick={onClose}
            className="text-text-subtle hover:text-text transition-colors duration-100 p-1 -mr-1 rounded-xs hover:bg-surface-muted"
            aria-label="Close"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default Modal;
