/**
 * fileIcons.tsx
 * 
 * Shared utility for getting file icons based on file type
 */

import {
  FileTextIcon,
  BookIcon,
  ImageIcon,
  FileIcon,
  FileCodeIcon,
  DatabaseIcon,
} from 'lucide-react';
import { getFileType } from '../types/project';

/**
 * Get the appropriate icon component for a file based on its name
 */
export function getFileIcon(fileName: string, className: string = 'w-4 h-4', strokeWidth: number = 1.5): JSX.Element {
  const fileType = getFileType(fileName);

  switch (fileType) {
    case 'tex':
      return <FileTextIcon className={`${className} text-blue-500`} strokeWidth={strokeWidth} />;
    case 'bib':
      return <BookIcon className={`${className} text-orange-500`} strokeWidth={strokeWidth} />;
    case 'image':
      return <ImageIcon className={`${className} text-purple-500`} strokeWidth={strokeWidth} />;
    case 'pdf':
      return <FileIcon className={`${className} text-red-500`} strokeWidth={strokeWidth} />;
    case 'code':
      return <FileCodeIcon className={`${className} text-green-500`} strokeWidth={strokeWidth} />;
    case 'data':
      return <DatabaseIcon className={`${className} text-yellow-500`} strokeWidth={strokeWidth} />;
    default:
      return <FileIcon className={className} strokeWidth={strokeWidth} />;
  }
}
