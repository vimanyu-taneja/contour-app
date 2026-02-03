/**
 * Types for project and file management
 */

export interface ProjectFile {
  id: string;
  name: string;
  type: 'file' | 'folder';
  content?: string; // For files only
  children?: ProjectFile[]; // For folders only
  isExpanded?: boolean;
  path: string; // Full path from root
  extension?: string; // e.g., '.tex', '.bib', '.png'
}

export interface Project {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  files: ProjectFile[];
  mainFile: string; // Path to the main .tex file
}

export type FileType = 
  | 'tex' 
  | 'bib' 
  | 'image' 
  | 'pdf' 
  | 'code' 
  | 'data' 
  | 'unknown';

export const getFileType = (filename: string): FileType => {
  const ext = filename.split('.').pop()?.toLowerCase();
  
  if (ext === 'tex') return 'tex';
  if (ext === 'bib') return 'bib';
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext || '')) return 'image';
  if (ext === 'pdf') return 'pdf';
  if (['py', 'js', 'ts', 'jsx', 'tsx', 'cpp', 'c', 'h', 'java', 'rs'].includes(ext || '')) return 'code';
  if (['csv', 'json', 'xml', 'yaml', 'yml'].includes(ext || '')) return 'data';
  
  return 'unknown';
};
