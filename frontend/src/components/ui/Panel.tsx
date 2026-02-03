/**
 * Panel.tsx
 *
 * Container primitive for content areas.
 * Precision Studio aesthetic - clean surfaces with subtle hierarchy.
 */

import { ReactNode } from 'react';

interface PanelProps {
  children: ReactNode;
  className?: string;
  variant?: 'default' | 'muted' | 'bordered' | 'elevated';
}

const variantClasses = {
  default: 'bg-surface',
  muted: 'bg-surface-muted',
  bordered: 'bg-surface border border-border rounded-sharp',
  elevated: 'bg-surface-elevated border border-border rounded-sharp shadow-subtle',
};

function Panel({ children, className = '', variant = 'default' }: PanelProps) {
  return (
    <div className={`${variantClasses[variant]} ${className}`}>
      {children}
    </div>
  );
}

export default Panel;
