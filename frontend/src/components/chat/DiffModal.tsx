/**
 * DiffModal.tsx
 *
 * Full-screen modal for viewing file diffs using react-diff-viewer-continued.
 * Supports side-by-side and unified views with syntax highlighting.
 */

import { useState, useMemo } from 'react';
import ReactDiffViewer, { DiffMethod } from 'react-diff-viewer-continued';
import {
  XIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Columns2Icon,
  AlignJustifyIcon,
} from 'lucide-react';
import { PendingChange } from '../../contexts/PendingChangesContext';

interface DiffModalProps {
  change: PendingChange | null;
  allChanges?: PendingChange[];
  currentIndex?: number;
  onClose: () => void;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onNavigate?: (index: number) => void;
}

export default function DiffModal({
  change,
  allChanges = [],
  currentIndex = 0,
  onClose,
  onAccept,
  onReject,
  onNavigate,
}: DiffModalProps) {
  const [splitView, setSplitView] = useState(true);

  // Detect dark mode
  const isDark = useMemo(() => {
    return document.documentElement.classList.contains('dark');
  }, []);

  if (!change) return null;

  const hasMultiple = allChanges.length > 1;
  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex < allChanges.length - 1;

  // Custom theme matching Contour design system
  const customStyles = {
    variables: {
      light: {
        diffViewerBackground: '#ffffff',
        diffViewerColor: '#1a1a1a',
        addedBackground: 'rgba(20, 174, 92, 0.08)',
        addedColor: '#14ae5c',
        removedBackground: 'rgba(242, 72, 34, 0.08)',
        removedColor: '#f24822',
        wordAddedBackground: 'rgba(20, 174, 92, 0.2)',
        wordRemovedBackground: 'rgba(242, 72, 34, 0.2)',
        addedGutterBackground: 'rgba(20, 174, 92, 0.12)',
        removedGutterBackground: 'rgba(242, 72, 34, 0.12)',
        gutterBackground: '#f8f8f8',
        gutterBackgroundDark: '#f2f2f2',
        highlightBackground: 'rgba(13, 153, 255, 0.08)',
        highlightGutterBackground: 'rgba(13, 153, 255, 0.12)',
        codeFoldGutterBackground: '#f2f2f2',
        codeFoldBackground: '#f8f8f8',
        emptyLineBackground: '#f8f8f8',
        gutterColor: '#9a9a9a',
        addedGutterColor: '#14ae5c',
        removedGutterColor: '#f24822',
        codeFoldContentColor: '#6b6b6b',
        diffViewerTitleBackground: '#f2f2f2',
        diffViewerTitleColor: '#1a1a1a',
        diffViewerTitleBorderColor: 'rgba(0, 0, 0, 0.06)',
      },
      dark: {
        diffViewerBackground: '#252525',
        diffViewerColor: '#f5f5f5',
        addedBackground: 'rgba(27, 196, 125, 0.12)',
        addedColor: '#1bc47d',
        removedBackground: 'rgba(255, 98, 80, 0.12)',
        removedColor: '#ff6250',
        wordAddedBackground: 'rgba(27, 196, 125, 0.25)',
        wordRemovedBackground: 'rgba(255, 98, 80, 0.25)',
        addedGutterBackground: 'rgba(27, 196, 125, 0.15)',
        removedGutterBackground: 'rgba(255, 98, 80, 0.15)',
        gutterBackground: '#2c2c2c',
        gutterBackgroundDark: '#252525',
        highlightBackground: 'rgba(13, 153, 255, 0.12)',
        highlightGutterBackground: 'rgba(13, 153, 255, 0.15)',
        codeFoldGutterBackground: '#2c2c2c',
        codeFoldBackground: '#252525',
        emptyLineBackground: '#252525',
        gutterColor: '#6b6b6b',
        addedGutterColor: '#1bc47d',
        removedGutterColor: '#ff6250',
        codeFoldContentColor: '#a0a0a0',
        diffViewerTitleBackground: '#2c2c2c',
        diffViewerTitleColor: '#f5f5f5',
        diffViewerTitleBorderColor: 'rgba(255, 255, 255, 0.06)',
      },
    },
    line: {
      padding: '4px 8px',
      fontSize: '12px',
      fontFamily: 'var(--font-family-mono)',
    },
    gutter: {
      padding: '0 8px',
      minWidth: '40px',
      fontSize: '11px',
      fontFamily: 'var(--font-family-mono)',
    },
    contentText: {
      fontFamily: 'var(--font-family-mono)',
      fontSize: '12px',
      lineHeight: '1.5',
    },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="w-[90vw] max-w-6xl h-[85vh] bg-surface rounded-sharp shadow-elevated flex flex-col overflow-hidden border border-border">
        {/* Header */}
        <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-surface-muted/50">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-medium text-text">{change.fileName}</h2>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-mono text-success">+{change.addedLines}</span>
              <span className="text-xs font-mono text-danger">-{change.removedLines}</span>
            </div>
            {hasMultiple && (
              <span className="text-xs text-text-subtle ml-2">
                {currentIndex + 1} of {allChanges.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* View toggle */}
            <div className="flex items-center border border-border rounded-sharp overflow-hidden">
              <button
                onClick={() => setSplitView(true)}
                className={`p-1.5 transition-colors ${
                  splitView
                    ? 'bg-accent text-white'
                    : 'bg-surface text-text-muted hover:text-text hover:bg-surface-muted'
                }`}
                title="Side by side"
              >
                <Columns2Icon className="w-4 h-4" />
              </button>
              <button
                onClick={() => setSplitView(false)}
                className={`p-1.5 transition-colors ${
                  !splitView
                    ? 'bg-accent text-white'
                    : 'bg-surface text-text-muted hover:text-text hover:bg-surface-muted'
                }`}
                title="Unified"
              >
                <AlignJustifyIcon className="w-4 h-4" />
              </button>
            </div>

            {/* Navigation */}
            {hasMultiple && onNavigate && (
              <div className="flex items-center border border-border rounded-sharp overflow-hidden">
                <button
                  onClick={() => canGoPrev && onNavigate(currentIndex - 1)}
                  disabled={!canGoPrev}
                  className={`p-1.5 transition-colors ${
                    canGoPrev
                      ? 'text-text-muted hover:text-text hover:bg-surface-muted'
                      : 'text-text-subtle cursor-not-allowed'
                  }`}
                  title="Previous file"
                >
                  <ChevronLeftIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={() => canGoNext && onNavigate(currentIndex + 1)}
                  disabled={!canGoNext}
                  className={`p-1.5 transition-colors ${
                    canGoNext
                      ? 'text-text-muted hover:text-text hover:bg-surface-muted'
                      : 'text-text-subtle cursor-not-allowed'
                  }`}
                  title="Next file"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Close */}
            <button
              onClick={onClose}
              className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-sharp transition-colors"
              title="Close"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Diff viewer */}
        <div className="flex-1 overflow-auto">
          <ReactDiffViewer
            oldValue={change.originalContent}
            newValue={change.suggestedContent}
            splitView={splitView}
            useDarkTheme={isDark}
            styles={customStyles}
            compareMethod={DiffMethod.WORDS}
            hideLineNumbers={false}
            showDiffOnly={false}
            leftTitle="Original"
            rightTitle="Suggested"
          />
        </div>

        {/* Footer with actions */}
        <div className="px-4 py-3 border-t border-border flex items-center justify-between bg-surface-muted/50">
          <div className="text-xs text-text-muted">
            Review the changes and accept or reject
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onReject(change.id)}
              className="px-4 py-2 text-sm font-medium bg-surface-muted hover:bg-background text-text-muted rounded-sharp border border-border transition-colors flex items-center gap-1.5"
            >
              <XIcon className="w-4 h-4" />
              Reject
            </button>
            <button
              onClick={() => onAccept(change.id)}
              className="px-4 py-2 text-sm font-medium bg-success/90 hover:bg-success text-white rounded-sharp transition-colors flex items-center gap-1.5"
            >
              <CheckIcon className="w-4 h-4" />
              Accept
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
