/**
 * PendingChangesBar.tsx
 *
 * Fixed bar at bottom of chat panel showing pending file changes.
 * Expand/collapse to see file list with accept/reject actions.
 */

import {
  ChevronUpIcon,
  ChevronDownIcon,
  CheckIcon,
  XIcon,
  FileCodeIcon,
  EyeIcon,
} from 'lucide-react';
import { PendingChange } from '../../contexts/PendingChangesContext';

interface PendingChangesBarProps {
  changes: PendingChange[];
  totalFiles: number;
  totalAdded: number;
  totalRemoved: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onAcceptFile: (id: string) => void;
  onRejectFile: (id: string) => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
  onViewDiff: (change: PendingChange) => void;
}

export default function PendingChangesBar({
  changes,
  totalFiles,
  totalAdded,
  totalRemoved,
  isExpanded,
  onToggleExpand,
  onAcceptFile,
  onRejectFile,
  onAcceptAll,
  onRejectAll,
  onViewDiff,
}: PendingChangesBarProps) {
  if (totalFiles === 0) return null;

  return (
    <div className="pending-bar border-t border-border bg-surface flex-shrink-0">
      {/* Collapsed bar */}
      <div
        className="px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-surface-muted/50 transition-colors"
        onClick={onToggleExpand}
      >
        <div className="flex items-center gap-2">
          <FileCodeIcon className="w-4 h-4 text-accent" />
          <span className="text-sm font-medium text-text">
            {totalFiles} file{totalFiles !== 1 ? 's' : ''} changed
          </span>
          <div className="flex items-center gap-1.5 ml-1">
            <span className="text-xs font-mono text-success">+{totalAdded}</span>
            <span className="text-xs font-mono text-danger">-{totalRemoved}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onAcceptAll();
            }}
            className="px-2.5 py-1 text-xs font-medium bg-success/90 hover:bg-success text-white rounded-sharp transition-colors flex items-center gap-1"
          >
            <CheckIcon className="w-3 h-3" />
            Accept All
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRejectAll();
            }}
            className="px-2.5 py-1 text-xs font-medium bg-surface-muted hover:bg-background text-text-muted rounded-sharp border border-border transition-colors flex items-center gap-1"
          >
            <XIcon className="w-3 h-3" />
            Reject All
          </button>
          {isExpanded ? (
            <ChevronDownIcon className="w-4 h-4 text-text-subtle" />
          ) : (
            <ChevronUpIcon className="w-4 h-4 text-text-subtle" />
          )}
        </div>
      </div>

      {/* Expanded file list */}
      {isExpanded && (
        <div className="border-t border-border max-h-48 overflow-y-auto">
          {changes.map((change) => (
            <div
              key={change.id}
              className="px-3 py-2 flex items-center justify-between hover:bg-surface-muted/30 transition-colors border-b border-border last:border-b-0"
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <FileCodeIcon className="w-3.5 h-3.5 text-text-muted flex-shrink-0" />
                <span className="text-sm text-text truncate">{change.fileName}</span>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-2xs font-mono text-success">+{change.addedLines}</span>
                  <span className="text-2xs font-mono text-danger">-{change.removedLines}</span>
                </div>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0 ml-2">
                <button
                  onClick={() => onViewDiff(change)}
                  className="p-1.5 text-text-subtle hover:text-accent hover:bg-accent-muted rounded-sharp transition-colors"
                  title="View diff"
                >
                  <EyeIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onAcceptFile(change.id)}
                  className="p-1.5 text-text-subtle hover:text-success hover:bg-success-surface rounded-sharp transition-colors"
                  title="Accept"
                >
                  <CheckIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onRejectFile(change.id)}
                  className="p-1.5 text-text-subtle hover:text-danger hover:bg-danger-surface rounded-sharp transition-colors"
                  title="Reject"
                >
                  <XIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
