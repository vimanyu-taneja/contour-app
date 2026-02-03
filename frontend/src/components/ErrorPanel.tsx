/**
 * ErrorPanel.tsx
 *
 * Compilation error display.
 * Precision Studio aesthetic - clear, scannable, dismissible.
 */

import { X } from 'lucide-react';

interface ErrorPanelProps {
  error: string;
  onDismiss: () => void;
}

function ErrorPanel({ error, onDismiss }: ErrorPanelProps) {
  return (
    <div className="border-t border-danger/15 bg-danger-surface max-h-44 flex flex-col">
      {/* Header */}
      <div className="h-9 px-3 flex items-center justify-between border-b border-danger/10 flex-shrink-0">
        <span className="text-2xs font-medium text-danger uppercase tracking-wider">
          Compilation Error
        </span>
        <button
          onClick={onDismiss}
          className="p-1 -mr-1 text-danger/70 hover:text-danger hover:bg-danger/10 rounded-xs transition-colors duration-100"
          aria-label="Dismiss error"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>

      {/* Error content */}
      <div className="flex-1 overflow-auto p-3">
        <pre className="text-xs font-mono text-danger whitespace-pre-wrap break-words leading-relaxed m-0">
          {error}
        </pre>
      </div>
    </div>
  );
}

export default ErrorPanel;
