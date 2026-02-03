/**
 * FilesPanel.tsx
 * 
 * Files sidebar with two collapsible sections:
 * - File tree: Shows project files with CRUD operations
 * - File outline: Displays LaTeX document structure
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { nanoid } from 'nanoid';
import {
  FolderIcon,
  FolderOpenIcon,
  PlusIcon,
  FolderPlusIcon,
  UploadIcon,
  XIcon,
  ChevronRightIcon,
  ChevronDownIcon,
  FilePlus,
} from 'lucide-react';
import { ProjectFile } from '../types/project';
import { useProject } from '../contexts/ProjectContext';
import { getFileIcon } from '../utils/fileIcons';

interface OutlineItem {
  id: string;
  title: string;
  level: number; // 1 for section, 2 for subsection, etc.
  lineNumber: number;
  children?: OutlineItem[];
  isExpanded?: boolean;
}

interface FilesPanelProps {
  onOutlineItemClick?: (lineNumber: number) => void;
  onClose?: () => void;
}

// Parse LaTeX content to extract document structure
function parseLatexOutline(content: string): OutlineItem[] {
  const lines = content.split('\n');
  const outline: OutlineItem[] = [];
  const stack: { item: OutlineItem; level: number }[] = [];

  // Regex patterns for different section levels
  const patterns = [
    { regex: /\\part\*?\{([^}]+)\}/, level: 0 },
    { regex: /\\chapter\*?\{([^}]+)\}/, level: 1 },
    { regex: /\\section\*?\{([^}]+)\}/, level: 2 },
    { regex: /\\subsection\*?\{([^}]+)\}/, level: 3 },
    { regex: /\\subsubsection\*?\{([^}]+)\}/, level: 4 },
    { regex: /\\paragraph\*?\{([^}]+)\}/, level: 5 },
    { regex: /\\subparagraph\*?\{([^}]+)\}/, level: 6 },
  ];

  lines.forEach((line, index) => {
    for (const { regex, level } of patterns) {
      const match = line.match(regex);
      if (match) {
        const item: OutlineItem = {
          id: `outline-${index}`,
          title: match[1],
          level,
          lineNumber: index + 1,
          children: [],
          isExpanded: true,
        };

        // Pop stack until we find the appropriate parent
        while (stack.length > 0 && stack[stack.length - 1].level >= level) {
          stack.pop();
        }

        if (stack.length === 0) {
          outline.push(item);
        } else {
          stack[stack.length - 1].item.children?.push(item);
        }

        stack.push({ item, level });
        break;
      }
    }
  });

  return outline;
}

// Mock file tree data (in a real app, this would come from file system)
const MOCK_FILE_TREE: ProjectFile[] = [
  {
    id: 'root',
    name: 'main.tex',
    type: 'file',
    path: 'main.tex',
    extension: '.tex',
  },
];

function FilesPanel({ onOutlineItemClick, onClose }: FilesPanelProps) {
  const { currentProject, currentFile, setCurrentFile, addFile } = useProject();
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [isFileTreeOpen, setIsFileTreeOpen] = useState(true);
  const [isFileOutlineOpen, setIsFileOutlineOpen] = useState(true);
  const [dividerPosition, setDividerPosition] = useState(50); // percentage
  const [isDragging, setIsDragging] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [creatingNewItem, setCreatingNewItem] = useState<{ type: 'file' | 'folder'; parentId?: string } | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const newItemInputRef = useRef<HTMLInputElement>(null);

  // Parse outline when current file changes (only for .tex files)
  useEffect(() => {
    if (currentFile?.extension === '.tex' && currentFile.content) {
      const parsed = parseLatexOutline(currentFile.content);
      setOutline(parsed);
    } else {
      setOutline([]);
    }
  }, [currentFile]);

  // Handle divider drag
  const handleDividerMouseDown = useCallback(() => {
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;

      const rect = containerRef.current.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const percentage = (y / rect.height) * 100;

      // Clamp between 20% and 80%
      const clampedPercentage = Math.max(20, Math.min(80, percentage));
      setDividerPosition(clampedPercentage);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  // Toggle file tree section
  const toggleFileTreeSection = useCallback(() => {
    setIsFileTreeOpen(prev => {
      const newTreeState = !prev;
      // If closing tree and outline is already closed, open outline
      if (!newTreeState && !isFileOutlineOpen) {
        setIsFileOutlineOpen(true);
      }
      return newTreeState;
    });
  }, [isFileOutlineOpen]);

  // Toggle file outline section
  const toggleFileOutlineSection = useCallback(() => {
    setIsFileOutlineOpen(prev => {
      const newOutlineState = !prev;
      // If closing outline and tree is already closed, open tree
      if (!newOutlineState && !isFileTreeOpen) {
        setIsFileTreeOpen(true);
      }
      return newOutlineState;
    });
  }, [isFileTreeOpen]);

  // Toggle folder expand/collapse
  const toggleFolder = useCallback((nodeId: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  // Toggle outline item expand/collapse
  const toggleOutlineItem = useCallback((itemId: string) => {
    const toggleInOutline = (items: OutlineItem[]): OutlineItem[] => {
      return items.map(item => {
        if (item.id === itemId) {
          return { ...item, isExpanded: !item.isExpanded };
        }
        if (item.children) {
          return { ...item, children: toggleInOutline(item.children) };
        }
        return item;
      });
    };
    setOutline(prev => toggleInOutline(prev));
  }, []);

  // Handle file click
  const handleFileClick = useCallback((file: ProjectFile) => {
    if (file.type === 'file') {
      setCurrentFile(file);
    }
  }, [setCurrentFile]);

  // Handle outline item click
  const handleOutlineClick = useCallback((item: OutlineItem) => {
    if (onOutlineItemClick) {
      onOutlineItemClick(item.lineNumber);
    }
  }, [onOutlineItemClick]);

  // Handle new file creation
  const handleNewFile = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentProject) return;

    setCreatingNewItem({ type: 'file' });
    setNewItemName('');
  }, [currentProject]);

  // Handle new folder creation
  const handleNewFolder = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentProject) return;

    setCreatingNewItem({ type: 'folder' });
    setNewItemName('');
  }, [currentProject]);

  // Handle completing the new item creation
  const handleCompleteNewItem = useCallback(() => {
    if (!creatingNewItem || !newItemName.trim()) {
      setCreatingNewItem(null);
      setNewItemName('');
      return;
    }

    if (creatingNewItem.type === 'file') {
      const extension = newItemName.includes('.') 
        ? newItemName.substring(newItemName.lastIndexOf('.'))
        : '.tex';

      const newFile: ProjectFile = {
        id: nanoid(10),
        name: newItemName,
        type: 'file',
        path: newItemName,
        extension,
        content: extension === '.tex' 
          ? '% New LaTeX file\n\n' 
          : extension === '.bib'
          ? '% New BibTeX file\n\n'
          : '',
      };

      addFile(newFile);
      setCurrentFile(newFile);
    } else {
      const newFolder: ProjectFile = {
        id: nanoid(10),
        name: newItemName,
        type: 'folder',
        path: newItemName,
        children: [],
      };

      addFile(newFolder);
      setExpandedFolders(prev => new Set([...prev, newFolder.id]));
    }

    setCreatingNewItem(null);
    setNewItemName('');
  }, [creatingNewItem, newItemName, addFile, setCurrentFile]);

  // Handle canceling the new item creation
  const handleCancelNewItem = useCallback(() => {
    setCreatingNewItem(null);
    setNewItemName('');
  }, []);

  // Auto-focus the input when creating a new item
  useEffect(() => {
    if (creatingNewItem && newItemInputRef.current) {
      newItemInputRef.current.focus();
    }
  }, [creatingNewItem]);

  // Handle file upload
  const handleUpload = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentProject) return;
    fileInputRef.current?.click();
  }, [currentProject]);

  // Handle file input change
  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !currentProject) return;

    Array.from(files).forEach(file => {
      const extension = file.name.includes('.') 
        ? file.name.substring(file.name.lastIndexOf('.'))
        : '';

      // Check if file is text-based or binary
      const textExtensions = ['.tex', '.bib', '.cls', '.sty', '.txt', '.md', '.json', '.xml', '.html', '.css', '.js', '.ts'];
      const isTextFile = textExtensions.includes(extension.toLowerCase());

      if (isTextFile) {
        // Read text files
        const reader = new FileReader();
        reader.onload = (event) => {
          const content = event.target?.result as string;

          const newFile: ProjectFile = {
            id: nanoid(10),
            name: file.name,
            type: 'file',
            path: file.name,
            extension,
            content,
          };

          addFile(newFile);
        };
        reader.readAsText(file);
      } else {
        // For binary files (images, PDFs, etc.), store as data URL
        const reader = new FileReader();
        reader.onload = (event) => {
          const dataUrl = event.target?.result as string;

          const newFile: ProjectFile = {
            id: nanoid(10),
            name: file.name,
            type: 'file',
            path: file.name,
            extension,
            content: dataUrl, // Store as data URL for binary files
          };

          addFile(newFile);
        };
        reader.readAsDataURL(file);
      }
    });

    // Reset input
    e.target.value = '';
  }, [currentProject, addFile]);

  // Render file tree node
  const renderFileNode = (node: ProjectFile, depth: number = 0): JSX.Element => {
    const isFolder = node.type === 'folder';
    const isExpanded = expandedFolders.has(node.id);
    const isActive = currentFile?.id === node.id;

    return (
      <div key={node.id}>
        <div
          className={`flex items-center gap-1.5 h-7 px-2 hover:bg-surface-muted rounded-xs cursor-pointer group transition-colors duration-75 ${
            isActive ? 'bg-accent-muted text-accent' : ''
          }`}
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
          onClick={() => isFolder ? toggleFolder(node.id) : handleFileClick(node)}
        >
          {isFolder && (
            <span className="text-text-subtle">
              {isExpanded ? (
                <ChevronDownIcon className="w-3 h-3" strokeWidth={1.5} />
              ) : (
                <ChevronRightIcon className="w-3 h-3" strokeWidth={1.5} />
              )}
            </span>
          )}
          <span className={isActive ? 'text-accent' : 'text-text-muted'}>
            {isFolder ? (
              isExpanded ? (
                <FolderOpenIcon className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <FolderIcon className="w-4 h-4" strokeWidth={1.5} />
              )
            ) : (
              getFileIcon(node.name)
            )}
          </span>
          <span className={`text-sm truncate flex-1 ${isActive ? 'text-accent font-medium' : 'text-text'}`}>
            {node.name}
          </span>
        </div>
        {isFolder && isExpanded && node.children && (
          <div>
            {node.children.map(child => renderFileNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  // Render outline item
  const renderOutlineItem = (item: OutlineItem, depth: number = 0): JSX.Element => {
    const hasChildren = item.children && item.children.length > 0;
    const isExpanded = item.isExpanded ?? true;
    const indent = item.level * 12;

    return (
      <div key={item.id}>
        <div
          className="flex items-center gap-1.5 h-7 px-2 hover:bg-surface-muted rounded-xs cursor-pointer group transition-colors duration-75"
          style={{ paddingLeft: `${indent + 8}px` }}
          onClick={() => {
            if (hasChildren) {
              toggleOutlineItem(item.id);
            }
            handleOutlineClick(item);
          }}
        >
          {hasChildren ? (
            <span className="text-text-subtle">
              {isExpanded ? (
                <ChevronDownIcon className="w-3 h-3" strokeWidth={1.5} />
              ) : (
                <ChevronRightIcon className="w-3 h-3" strokeWidth={1.5} />
              )}
            </span>
          ) : (
            <span className="w-3" />
          )}
          <span className="text-sm text-text truncate flex-1">{item.title}</span>
          <span className="text-2xs text-text-subtle opacity-0 group-hover:opacity-100 font-mono transition-opacity duration-75">
            {item.lineNumber}
          </span>
        </div>
        {hasChildren && isExpanded && (
          <div>
            {item.children!.map(child => renderOutlineItem(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={containerRef} className="flex flex-col h-full">
      {/* Hidden file input for uploads */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* File Tree Section */}
      <div
        className="flex flex-col overflow-hidden flex-shrink-0"
        style={{
          height: isFileTreeOpen && isFileOutlineOpen
            ? `${dividerPosition}%`
            : isFileTreeOpen
            ? 'calc(100% - 44px)' // Leave space for outline header (h-11)
            : 'auto',
        }}
      >
        {/* File Tree Header */}
        <button
          onClick={toggleFileTreeSection}
          className="flex items-center justify-between h-11 px-3 hover:bg-surface-muted transition-colors duration-100 border-b border-border flex-shrink-0"
        >
          <div className="flex items-center gap-2">
            {isFileTreeOpen ? (
              <ChevronDownIcon className="w-3.5 h-3.5 text-text-subtle" strokeWidth={1.5} />
            ) : (
              <ChevronRightIcon className="w-3.5 h-3.5 text-text-subtle" strokeWidth={1.5} />
            )}
            <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">
              Files
            </span>
          </div>
          {isFileTreeOpen && (
            <div className="flex items-center gap-0.5">
              <button
                onClick={handleNewFile}
                className="p-1 hover:bg-background rounded-xs transition-colors duration-75"
                title="New file"
              >
                <FilePlus className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.5} />
              </button>
              <button
                onClick={handleNewFolder}
                className="p-1 hover:bg-background rounded-xs transition-colors duration-75"
                title="New folder"
              >
                <FolderPlusIcon className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.5} />
              </button>
              <button
                onClick={handleUpload}
                className="p-1 hover:bg-background rounded-xs transition-colors duration-75"
                title="Upload"
              >
                <UploadIcon className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.5} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClose?.();
                }}
                className="p-1 hover:bg-background rounded-xs transition-colors duration-75"
                title="Close sidebar"
              >
                <XIcon className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </button>

        {/* File Tree Content */}
        {isFileTreeOpen && (
          <div className="flex-1 overflow-auto px-2 py-2">
            {creatingNewItem && (
              <div className="flex items-center gap-1.5 h-7 px-2 mb-1">
                <span className="text-text-muted">
                  {creatingNewItem.type === 'folder' ? (
                    <FolderIcon className="w-4 h-4" strokeWidth={1.5} />
                  ) : (
                    <FilePlus className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </span>
                <input
                  ref={newItemInputRef}
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCompleteNewItem();
                    } else if (e.key === 'Escape') {
                      handleCancelNewItem();
                    }
                  }}
                  onBlur={handleCompleteNewItem}
                  placeholder={creatingNewItem.type === 'folder' ? 'folder name' : 'filename.tex'}
                  className="flex-1 text-sm bg-surface border border-accent rounded-xs px-1.5 py-0.5 text-text focus:outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
            )}
            {currentProject?.files && currentProject.files.length > 0 ? (
              currentProject.files.map(node => renderFileNode(node))
            ) : (
              <div className="text-xs text-text-subtle px-2 py-4">
                No files in project
              </div>
            )}
          </div>
        )}
      </div>

      {/* Resizable Divider */}
      {isFileTreeOpen && isFileOutlineOpen && (
        <div
          className="h-px hover:h-0.5 bg-border hover:bg-accent transition-all duration-100 cursor-row-resize flex-shrink-0"
          onMouseDown={handleDividerMouseDown}
        />
      )}

      {/* File Outline Section */}
      <div
        className="flex flex-col overflow-hidden flex-shrink-0"
        style={{
          height: isFileTreeOpen && isFileOutlineOpen
            ? `${100 - dividerPosition}%`
            : isFileOutlineOpen
            ? 'calc(100% - 44px)' // Leave space for tree header
            : 'auto',
        }}
      >
        {/* File Outline Header */}
        <button
          onClick={toggleFileOutlineSection}
          className="flex items-center justify-between h-11 px-3 hover:bg-surface-muted transition-colors duration-100 border-t border-border flex-shrink-0"
        >
          <div className="flex items-center gap-2">
            {isFileOutlineOpen ? (
              <ChevronDownIcon className="w-3.5 h-3.5 text-text-subtle" strokeWidth={1.5} />
            ) : (
              <ChevronRightIcon className="w-3.5 h-3.5 text-text-subtle" strokeWidth={1.5} />
            )}
            <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">
              Outline
            </span>
          </div>
        </button>

        {/* File Outline Content */}
        {isFileOutlineOpen && (
          <div className="flex-1 overflow-auto px-2 py-1.5">
            {outline.length > 0 ? (
              outline.map(item => renderOutlineItem(item))
            ) : (
              <div className="text-xs text-text-subtle px-2 py-4">
                No sections found in document
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default FilesPanel;
