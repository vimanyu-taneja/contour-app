/**
 * StatusBar.tsx
 * 
 * Bottom status bar for application state.
 * Minimal, informative, unobtrusive.
 */

import { ReactNode } from 'react';

interface StatusBarProps {
  children: ReactNode;
  className?: string;
}

function StatusBar({ children, className = '' }: StatusBarProps) {
  return (
    <div
      className={`
        h-7 px-3
        flex items-center justify-between
        bg-surface border-t border-border
        text-2xs text-text-muted font-ui
        ${className}
      `.replace(/\s+/g, ' ').trim()}
    >
      {children}
    </div>
  );
}

interface StatusBarItemProps {
  children: ReactNode;
  className?: string;
}

function StatusBarItem({ children, className = '' }: StatusBarItemProps) {
  return (
    <span className={`flex items-center gap-1.5 ${className}`}>
      {children}
    </span>
  );
}

StatusBar.Item = StatusBarItem;

export default StatusBar;
