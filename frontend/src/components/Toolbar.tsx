/**
 * Toolbar.tsx
 * 
 * Editor toolbar with status indicators.
 * Minimal, functional, unobtrusive.
 */

import { Button } from './ui';

interface ToolbarProps {
  hasError: boolean;
}

function Toolbar({ hasError }: ToolbarProps) {
  return (
    <div className="h-11 px-3 flex items-center justify-between border-b border-border bg-surface">
      <div className="flex items-center gap-3">
        {/* Logo / Title */}
        <span className="font-display font-medium text-sm text-text tracking-tight">
          Contour
        </span>
        
        {/* Error indicator */}
        {hasError && (
          <>
            <div className="w-px h-4 bg-border" />
            <span className="text-2xs text-danger flex items-center gap-1">
              <svg 
                className="w-3 h-3" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" 
                />
              </svg>
              Error
            </span>
          </>
        )}
      </div>

      {/* Right side actions */}
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm">
          <svg 
            className="w-4 h-4" 
            fill="none" 
            viewBox="0 0 24 24" 
            stroke="currentColor"
          >
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={1.5} 
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" 
            />
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={1.5} 
              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" 
            />
          </svg>
        </Button>
      </div>
    </div>
  );
}

export default Toolbar;
