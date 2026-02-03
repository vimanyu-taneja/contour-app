/**
 * EditorBreadcrumb.tsx
 * 
 * Minimal file path indicator with refined typography and subtle hierarchy.
 * Matches Precision Studio aesthetic - calm, intentional, fade-to-background.
 */

import { getFileIcon } from '../utils/fileIcons';

interface EditorBreadcrumbProps {
  fileName: string;
  filePath?: string[];
}

export default function EditorBreadcrumb({ fileName, filePath = [] }: EditorBreadcrumbProps) {
  return (
    <div className="h-7 px-4 flex items-center border-b border-border bg-surface">
      <div className="flex items-center gap-2">
        {/* File icon - matches file tree */}
        {getFileIcon(fileName, 'w-3 h-3', 1.5)}
        
        {/* Path segments with refined separator */}
        <div className="flex items-center gap-1.5 text-2xs font-ui">
          {filePath.length > 0 && (
            <>
              {filePath.map((segment, index) => (
                <div key={index} className="flex items-center gap-1.5">
                  <span className="text-text-subtle hover:text-text-muted transition-colors cursor-pointer">
                    {segment}
                  </span>
                  <span className="text-text-subtle opacity-40">/</span>
                </div>
              ))}
            </>
          )}
          {/* Current filename - emphasized but not loud */}
          <span className="text-text font-medium">{fileName}</span>
        </div>
      </div>
    </div>
  );
}
