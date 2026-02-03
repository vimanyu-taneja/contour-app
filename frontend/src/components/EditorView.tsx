/**
 * EditorView.tsx
 * 
 * Main editor view component for editing a project
 */

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import LatexEditor, { LatexEditorRef, SelectionInfo } from '../LatexEditor';
import PdfPreview from '../PdfPreview';
import ErrorPanel from './ErrorPanel';
import AiChatPanel, { AiChatPanelRef } from './AiChatPanel';
import InlineEditModal from './InlineEditModal';
import FilesPanel from './FilesPanel';
import FindReplacePanel from './FindReplacePanel';
import SettingsPanel from './SettingsPanel';
import HelpModal from './HelpModal';
import EditorRibbon from './EditorRibbon';
import EditorBreadcrumb from './EditorBreadcrumb';
import ProjectDropdown from './ProjectDropdown';
import { ResizableSplitter, Modal } from './ui';
import { useLatexCompiler } from '../hooks/useLatexCompiler';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useProject } from '../contexts/ProjectContext';
import { PendingChangesProvider, usePendingChangesContext, PendingChange } from '../contexts/PendingChangesContext';
import {
  FileIcon,
  SearchIcon,
  BookOpenIcon,
  GitBranchIcon,
  MessageCircleIcon,
  SparklesIcon,
  ClockIcon,
  LayoutIcon,
  Share2,
  HelpCircleIcon,
  SettingsIcon,
  LoaderPinwheel,
} from 'lucide-react';

type SidebarItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
};

type ContextMenuState = {
  visible: boolean;
  x: number;
  y: number;
  itemId: string;
  side: 'left' | 'right';
} | null;

function EditorViewInner() {
  const navigate = useNavigate();
  const { projectId } = useParams<{ projectId: string }>();
  const { projects, currentProject, currentFile, setCurrentProject, updateFileContent } = useProject();
  const pendingChanges = usePendingChangesContext();
  
  const [isInlineEditOpen, setIsInlineEditOpen] = useState(false);
  const [inlineEditSelection, setInlineEditSelection] = useState<SelectionInfo | null>(null);
  const [isLeftDrawerOpen, setIsLeftDrawerOpen] = useState(false);
  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(false);
  const [activeLeftSidebarItem, setActiveLeftSidebarItem] = useState<string | null>(null);
  const [activeRightSidebarItem, setActiveRightSidebarItem] = useState<string | null>(null);
  const [leftDrawerWidth, setLeftDrawerWidth] = useState(250);
  const [rightDrawerWidth, setRightDrawerWidth] = useState(250);
  const [editorWidthRatio, setEditorWidthRatio] = useState(0.5); // Store as ratio instead of fixed width
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    const savedTheme = localStorage.getItem('contour-theme') as 'light' | 'dark' | 'system' | null;
    return savedTheme || 'system';
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [leftSidebarItems, setLeftSidebarItems] = useState<SidebarItem[]>(() => {
    const saved = localStorage.getItem('contour-left-sidebar-items');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Re-create icon elements (can't serialize React elements)
        return parsed.map((item: any) => ({
          ...item,
          icon: getIconForId(item.id)
        }));
      } catch {
        // Fall through to default
      }
    }
    return [
      { id: 'files', label: 'Files', icon: <FileIcon className="w-[18px] h-[18px]" strokeWidth={1.5} /> },
      { id: 'search', label: 'Search', icon: <SearchIcon className="w-[18px] h-[18px]" strokeWidth={1.5} /> },
      { id: 'references', label: 'References', icon: <BookOpenIcon className="w-[18px] h-[18px]" strokeWidth={1.5} /> },
      { id: 'git', label: 'Git', icon: <GitBranchIcon className="w-[18px] h-[18px]" strokeWidth={1.5} /> },
      { id: 'comments', label: 'Comments', icon: <MessageCircleIcon className="w-[18px] h-[18px]" strokeWidth={1.5} /> },
      { id: 'assistant', label: 'Assistant', icon: <SparklesIcon className="w-[18px] h-[18px]" strokeWidth={1.5} /> },
    ];
  });
  const [rightSidebarItems, setRightSidebarItems] = useState<SidebarItem[]>(() => {
    const saved = localStorage.getItem('contour-right-sidebar-items');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.map((item: any) => ({
          ...item,
          icon: getIconForId(item.id)
        }));
      } catch {
        // Fall through to default
      }
    }
    return [];
  });
  const [contextMenu, setContextMenu] = useState<ContextMenuState>(null);
  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
  const [draggedItemSide, setDraggedItemSide] = useState<'left' | 'right' | null>(null);
  const [currentTextStyle, setCurrentTextStyle] = useState('normal');
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isDraggingEditorSplitter, setIsDraggingEditorSplitter] = useState(false);
  
  const aiChatPanelRef = useRef<AiChatPanelRef>(null);
  const editorRef = useRef<LatexEditorRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentEditorDiffIdRef = useRef<string | null>(null);
  const [hasEditorDiff, setHasEditorDiff] = useState(false);

  // Show pending changes in the editor
  useEffect(() => {
    // When a new pending change is added, show it in the editor
    if (pendingChanges.changes.length > 0 && editorRef.current) {
      const latestChange = pendingChanges.changes[pendingChanges.changes.length - 1];

      // Only update if it's a new change
      if (currentEditorDiffIdRef.current !== latestChange.id) {
        currentEditorDiffIdRef.current = latestChange.id;
        editorRef.current.showInlineDiff({
          originalText: latestChange.originalContent,
          suggestedText: latestChange.suggestedContent,
          range: null, // Full document
        });
        setHasEditorDiff(true);
      }
    } else if (pendingChanges.changes.length === 0 && currentEditorDiffIdRef.current) {
      // All changes accepted/rejected, clear the editor diff
      currentEditorDiffIdRef.current = null;
      editorRef.current?.clearInlineDiff();
      setHasEditorDiff(false);
    }
  }, [pendingChanges.changes]);

  // Set up accept/reject callbacks for editor integration
  useEffect(() => {
    const unsubscribeAccept = pendingChanges.subscribeToAccept((change: PendingChange) => {
      // Apply the change to the editor
      if (currentFile && change.filePath === currentFile.path) {
        updateFileContent(currentFile.path, change.suggestedContent);
      }
      // Clear the editor diff if this was the displayed one
      if (currentEditorDiffIdRef.current === change.id) {
        currentEditorDiffIdRef.current = null;
        editorRef.current?.clearInlineDiff();
        setHasEditorDiff(false);
      }
    });

    const unsubscribeReject = pendingChanges.subscribeToReject((_change: PendingChange) => {
      // Clear the editor diff if this was the displayed one
      if (currentEditorDiffIdRef.current === _change.id) {
        currentEditorDiffIdRef.current = null;
        editorRef.current?.clearInlineDiff();
        setHasEditorDiff(false);
      }
    });

    return () => {
      unsubscribeAccept();
      unsubscribeReject();
    };
  }, [pendingChanges, currentFile, updateFileContent]);

  // Handle accept/reject from editor buttons
  const handleEditorAccept = useCallback(() => {
    const diffId = currentEditorDiffIdRef.current;
    if (diffId) {
      pendingChanges.acceptChange(diffId);
    }
  }, [pendingChanges]);

  const handleEditorReject = useCallback(() => {
    const diffId = currentEditorDiffIdRef.current;
    if (diffId) {
      pendingChanges.rejectChange(diffId);
    }
  }, [pendingChanges]);

  const MIN_DRAWER_WIDTH = 200;
  const MIN_EDITOR_WIDTH = 300;
  const MIN_PREVIEW_WIDTH = 300;

  // Helper function to get icon for an item id
  const getIconForId = (id: string) => {
    const iconMap: Record<string, React.ReactNode> = {
      'files': <FileIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />,
      'search': <SearchIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />,
      'references': <BookOpenIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />,
      'git': <GitBranchIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />,
      'comments': <MessageCircleIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />,
      'assistant': <SparklesIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />,
    };
    return iconMap[id] || null;
  };

  // Save sidebar items to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('contour-left-sidebar-items', JSON.stringify(
      leftSidebarItems.map(item => ({ id: item.id, label: item.label }))
    ));
  }, [leftSidebarItems]);

  useEffect(() => {
    localStorage.setItem('contour-right-sidebar-items', JSON.stringify(
      rightSidebarItems.map(item => ({ id: item.id, label: item.label }))
    ));
  }, [rightSidebarItems]);

  // Load project when component mounts or projectId changes
  // Note: We only want to set the project when projectId changes, not when projects array updates
  useEffect(() => {
    if (projectId && !currentProject) {
      const project = projects.find(p => p.id === projectId);
      if (project) {
        setCurrentProject(project);
      } else {
        // Project not found, redirect to dashboard
        navigate('/');
      }
    } else if (projectId && currentProject && currentProject.id !== projectId) {
      // Project ID changed, switch to new project
      const project = projects.find(p => p.id === projectId);
      if (project) {
        setCurrentProject(project);
      } else {
        navigate('/');
      }
    }
  }, [projectId]); // Only depend on projectId, not projects

  // Get current file content for editor
  const editorValue = currentFile?.content || '';
  
  // Check if current file is a .tex file
  const isTexFile = currentFile?.extension === '.tex';

  // Get the main .tex file content for compilation (always compile main.tex)
  // If there's a pending change for the main file, use the suggested content for preview
  const mainTexFile = currentProject?.files.find(f => f.path === currentProject.mainFile);
  const pendingChangeForMainFile = pendingChanges.changes.find(
    c => c.filePath === currentProject?.mainFile || c.fileName === mainTexFile?.name
  );
  const mainTexContent = pendingChangeForMainFile
    ? pendingChangeForMainFile.suggestedContent
    : (mainTexFile?.content || '');

  // Collect all non-.tex files from the project for compilation (memoized to prevent unnecessary re-renders)
  // This includes .bib, images, .cls, .sty, and any other auxiliary files
  const additionalFiles = useMemo(() => {
    return currentProject?.files
      .filter(file => file.type === 'file' && file.extension !== '.tex' && file.content && file.path !== currentProject.mainFile)
      .map(file => ({
        name: file.name,
        content: file.content || '',
      })) || [];
  }, [currentProject?.files, currentProject?.mainFile]);

  // Handle editor value change
  const handleEditorChange = useCallback((value: string | undefined) => {
    if (currentFile && value !== undefined) {
      updateFileContent(currentFile.path, value);
    }
  }, [currentFile, updateFileContent]);

  // Apply theme when it changes
  useEffect(() => {
    const applyTheme = (selectedTheme: 'light' | 'dark' | 'system') => {
      const root = document.documentElement;
      
      if (selectedTheme === 'system') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.classList.toggle('dark', prefersDark);
      } else {
        root.classList.toggle('dark', selectedTheme === 'dark');
      }
    };

    applyTheme(theme);

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = (e: MediaQueryListEvent) => {
        document.documentElement.classList.toggle('dark', e.matches);
      };
      
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    }
  }, [theme]);

  // Handle theme change
  const handleThemeChange = useCallback((newTheme: 'light' | 'dark' | 'system') => {
    setTheme(newTheme);
    localStorage.setItem('contour-theme', newTheme);
  }, []);

  // Always compile main.tex, not the currently open file
  const {
    pdfUrl,
    isCompiling,
    compileError,
    triggerCompile,
    clearError,
  } = useLatexCompiler(mainTexContent, true, additionalFiles);

  // Handle sidebar item click
  const handleSidebarItemClick = useCallback((itemId: string, side: 'left' | 'right') => {
    if (itemId === 'settings') {
      setIsSettingsOpen(true);
      return;
    }
    if (itemId === 'help') {
      setIsHelpOpen(true);
      return;
    }

    // Ignore clicks on placeholder items
    if (itemId === 'references' || itemId === 'git' || itemId === 'comments') {
      return;
    }

    if (side === 'left') {
      if (activeLeftSidebarItem === itemId && isLeftDrawerOpen) {
        setIsLeftDrawerOpen(false);
        setActiveLeftSidebarItem(null);
      } else {
        setActiveLeftSidebarItem(itemId);
        setIsLeftDrawerOpen(true);
      }
    } else {
      if (activeRightSidebarItem === itemId && isRightDrawerOpen) {
        setIsRightDrawerOpen(false);
        setActiveRightSidebarItem(null);
      } else {
        setActiveRightSidebarItem(itemId);
        setIsRightDrawerOpen(true);
      }
    }
  }, [activeLeftSidebarItem, activeRightSidebarItem, isLeftDrawerOpen, isRightDrawerOpen]);

  // Handle drawer resize
  const handleDrawerResize = useCallback((deltaX: number) => {
    setLeftDrawerWidth(prev => Math.max(MIN_DRAWER_WIDTH, prev + deltaX));
  }, []);

  // Handle right drawer resize
  const handleRightDrawerResize = useCallback((deltaX: number) => {
    setRightDrawerWidth(prev => Math.max(MIN_DRAWER_WIDTH, prev - deltaX));
  }, []);

  // Handle resizing editor/preview splitter
  const handleEditorPreviewResize = useCallback((deltaX: number) => {
    setEditorWidthRatio(prevRatio => {
      if (!containerRef.current) return prevRatio;
      
      const totalWidth = containerRef.current.offsetWidth;
      const currentEditorWidth = totalWidth * prevRatio;
      const newEditorWidth = currentEditorWidth + deltaX;
      const newPreviewWidth = totalWidth - newEditorWidth - 1; // -1 for splitter
      
      if (newEditorWidth >= MIN_EDITOR_WIDTH && newPreviewWidth >= MIN_PREVIEW_WIDTH) {
        return newEditorWidth / totalWidth;
      }
      return prevRatio;
    });
  }, []);

  const handleEditorPreviewDragStart = useCallback(() => {
    setIsDraggingEditorSplitter(true);
  }, []);

  const handleEditorPreviewDragEnd = useCallback(() => {
    setIsDraggingEditorSplitter(false);
  }, []);

  // Drag and drop handlers for sidebar reordering
  const handleDragStart = useCallback((index: number, side: 'left' | 'right') => {
    setDraggedItemIndex(index);
    setDraggedItemSide(side);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, index: number, side: 'left' | 'right') => {
    e.preventDefault();
    if (draggedItemIndex === null || draggedItemSide !== side || draggedItemIndex === index) return;

    const items = side === 'left' ? leftSidebarItems : rightSidebarItems;
    const setItems = side === 'left' ? setLeftSidebarItems : setRightSidebarItems;

    const newItems = [...items];
    const draggedItem = newItems[draggedItemIndex];
    newItems.splice(draggedItemIndex, 1);
    newItems.splice(index, 0, draggedItem);
    
    setItems(newItems);
    setDraggedItemIndex(index);
  }, [draggedItemIndex, draggedItemSide, leftSidebarItems, rightSidebarItems]);

  const handleDragEnd = useCallback(() => {
    setDraggedItemIndex(null);
    setDraggedItemSide(null);
  }, []);

  // Context menu handlers
  const handleContextMenu = useCallback((e: React.MouseEvent, itemId: string, side: 'left' | 'right') => {
    e.preventDefault();
    e.stopPropagation();
    
    // Calculate menu dimensions (approximate)
    const menuWidth = 160;
    const menuHeight = 40;
    
    // Calculate position, ensuring it stays within viewport
    let x = e.clientX;
    let y = e.clientY;
    
    // Check if menu would go off right edge
    if (x + menuWidth > window.innerWidth) {
      x = window.innerWidth - menuWidth - 10;
    }
    
    // Check if menu would go off bottom edge
    if (y + menuHeight > window.innerHeight) {
      y = window.innerHeight - menuHeight - 10;
    }
    
    // Ensure menu doesn't go off left edge
    if (x < 10) {
      x = 10;
    }
    
    // Ensure menu doesn't go off top edge
    if (y < 10) {
      y = 10;
    }
    
    setContextMenu({
      visible: true,
      x,
      y,
      itemId,
      side,
    });
  }, []);

  const handleCloseContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const handleMoveToOtherSide = useCallback(() => {
    if (!contextMenu) return;

    const { itemId, side } = contextMenu;
    
    if (side === 'left') {
      const item = leftSidebarItems.find(i => i.id === itemId);
      if (item) {
        setLeftSidebarItems(prev => prev.filter(i => i.id !== itemId));
        setRightSidebarItems(prev => [...prev, item]);
        
        // Close drawer if the active item was moved
        if (activeLeftSidebarItem === itemId) {
          setIsLeftDrawerOpen(false);
          setActiveLeftSidebarItem(null);
        }
      }
    } else {
      const item = rightSidebarItems.find(i => i.id === itemId);
      if (item) {
        setRightSidebarItems(prev => prev.filter(i => i.id !== itemId));
        setLeftSidebarItems(prev => [...prev, item]);
        
        // Close drawer if the active item was moved
        if (activeRightSidebarItem === itemId) {
          setIsRightDrawerOpen(false);
          setActiveRightSidebarItem(null);
        }
      }
    }

    setContextMenu(null);
  }, [contextMenu, leftSidebarItems, rightSidebarItems, activeLeftSidebarItem, activeRightSidebarItem]);

  // Close context menu when clicking outside
  useEffect(() => {
    if (contextMenu) {
      const handleClick = () => setContextMenu(null);
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
  }, [contextMenu]);

  // Handle opening the inline edit modal
  const handleOpenInlineEdit = useCallback(() => {
    if (!editorRef.current) return;
    
    const selection = editorRef.current.getSelection();
    setInlineEditSelection(selection);
    setIsInlineEditOpen(true);
  }, []);

  // Handle showing inline diff in the editor
  const handleShowDiff = useCallback((originalText: string, suggestedText: string) => {
    if (!editorRef.current) return;
    
    editorRef.current.showInlineDiff({
      originalText,
      suggestedText,
      range: inlineEditSelection,
    });
  }, [inlineEditSelection]);

  // Handle accepting the inline diff
  const handleAcceptEdit = useCallback(() => {
    if (!editorRef.current) return;
    editorRef.current.acceptInlineDiff();
  }, []);

  // Handle rejecting the inline diff
  const handleRejectEdit = useCallback(() => {
    if (!editorRef.current) return;
    editorRef.current.rejectInlineDiff();
  }, []);

  // Handle clearing the diff (for follow-up)
  const handleClearDiff = useCallback(() => {
    if (!editorRef.current) return;
    editorRef.current.clearInlineDiff();
  }, []);

  // Handle closing the inline edit modal
  const handleCloseInlineEdit = useCallback(() => {
    setIsInlineEditOpen(false);
    setInlineEditSelection(null);
    editorRef.current?.clearInlineDiff();
    editorRef.current?.removeModalViewZone();
    editorRef.current?.focus();
  }, []);

  // Handle inserting view zone for the modal
  const handleInsertViewZone = useCallback((lineNumber: number, element: HTMLElement, height: number) => {
    editorRef.current?.insertModalViewZone(lineNumber, element, height);
  }, []);

  // Handle removing view zone
  const handleRemoveViewZone = useCallback(() => {
    editorRef.current?.removeModalViewZone();
  }, []);

  // Register keyboard shortcuts
  useKeyboardShortcuts({
    compile: triggerCompile,
    toggleFiles: () => {
      const filesInLeft = leftSidebarItems.some(item => item.id === 'files');
      handleSidebarItemClick('files', filesInLeft ? 'left' : 'right');
    },
    toggleChat: () => {
      const assistantInLeft = leftSidebarItems.some(item => item.id === 'assistant');
      handleSidebarItemClick('assistant', assistantInLeft ? 'left' : 'right');
    },
  });

  // Update undo/redo state periodically
  useEffect(() => {
    const updateUndoRedoState = () => {
      if (editorRef.current) {
        setCanUndo(editorRef.current.canUndo());
        setCanRedo(editorRef.current.canRedo());
      }
    };

    updateUndoRedoState();
    
    const interval = setInterval(updateUndoRedoState, 500);
    return () => clearInterval(interval);
  }, [editorValue]);

  // Ribbon action handlers
  const handleUndo = useCallback(() => {
    editorRef.current?.undo();
  }, []);

  const handleRedo = useCallback(() => {
    editorRef.current?.redo();
  }, []);

  const handleTextStyleChange = useCallback((style: string) => {
    setCurrentTextStyle(style);
    const editor = editorRef.current;
    if (!editor) return;

    const selection = editor.getSelection();
    if (!selection) return;

    const selectedText = selection.selectedText || '';
    let wrappedText = '';

    switch (style) {
      case 'section':
        wrappedText = selectedText ? `\\section{${selectedText}}` : '\\section{}';
        break;
      case 'subsection':
        wrappedText = selectedText ? `\\subsection{${selectedText}}` : '\\subsection{}';
        break;
      case 'subsubsection':
        wrappedText = selectedText ? `\\subsubsection{${selectedText}}` : '\\subsubsection{}';
        break;
      case 'paragraph':
        wrappedText = selectedText ? `\\paragraph{${selectedText}}` : '\\paragraph{}';
        break;
      case 'subparagraph':
        wrappedText = selectedText ? `\\subparagraph{${selectedText}}` : '\\subparagraph{}';
        break;
      default:
        wrappedText = selectedText;
    }

    if (style !== 'normal') {
      editor.insertText(wrappedText);
    }
    editor.focus();
  }, []);

  const handleBold = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = editor.getSelection();
    if (!selection || !selection.selectedText) {
      editor.insertText('\\textbf{}');
      return;
    }

    const wrappedText = `\\textbf{${selection.selectedText}}`;
    editor.replaceSelection(wrappedText);
    editor.focus();
  }, []);

  const handleItalic = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = editor.getSelection();
    if (!selection || !selection.selectedText) {
      editor.insertText('\\textit{}');
      return;
    }

    const wrappedText = `\\textit{${selection.selectedText}}`;
    editor.replaceSelection(wrappedText);
    editor.focus();
  }, []);

  const handleBulletList = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const template = `\\begin{itemize}
  \\item 
  \\item 
\\end{itemize}`;
    
    editor.insertText(template);
    editor.focus();
  }, []);

  const handleNumberedList = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const template = `\\begin{enumerate}
  \\item 
  \\item 
\\end{enumerate}`;
    
    editor.insertText(template);
    editor.focus();
  }, []);

  const handleInsertEquation = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const template = `\\begin{equation}
  
\\end{equation}`;
    
    editor.insertText(template);
    editor.focus();
  }, []);

  const handleInsertSymbol = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.insertText('\\alpha');
    editor.focus();
  }, []);

  const handleEditorSettings = useCallback(() => {
    setIsSettingsOpen(true);
  }, []);

  const handleFindReplace = useCallback(() => {
    const searchInLeft = leftSidebarItems.some(item => item.id === 'search');
    const side = searchInLeft ? 'left' : 'right';
    const activeItem = side === 'left' ? activeLeftSidebarItem : activeRightSidebarItem;
    const isOpen = side === 'left' ? isLeftDrawerOpen : isRightDrawerOpen;
    
    if (activeItem === 'search' && isOpen) {
      if (side === 'left') {
        setIsLeftDrawerOpen(false);
      } else {
        setIsRightDrawerOpen(false);
      }
    } else {
      handleSidebarItemClick('search', side);
    }
  }, [activeLeftSidebarItem, activeRightSidebarItem, isLeftDrawerOpen, isRightDrawerOpen, leftSidebarItems, handleSidebarItemClick]);

  const handleDownloadPdf = useCallback(() => {
    if (pdfUrl) {
      const link = document.createElement('a');
      link.href = pdfUrl;
      link.download = `${currentProject?.title || 'document'}.pdf`;
      link.click();
    }
  }, [pdfUrl, currentProject]);

  const handleDownloadSource = useCallback(() => {
    // TODO: Implement source download as .zip
    console.log('Download source not yet implemented');
  }, []);

  const handleLogoClick = useCallback(() => {
    navigate('/');
  }, [navigate]);

  // Calculate available width for editor + preview area
  // Use a dynamic calculation that updates when the layout changes
  const [calculatedEditorWidth, setCalculatedEditorWidth] = useState(600);
  
  useEffect(() => {
    const updateWidths = () => {
      if (containerRef.current) {
        const containerWidth = containerRef.current.offsetWidth;
        const newEditorWidth = Math.max(MIN_EDITOR_WIDTH, Math.min(
          containerWidth * editorWidthRatio,
          containerWidth - MIN_PREVIEW_WIDTH - 1 // Ensure preview has minimum space
        ));
        setCalculatedEditorWidth(newEditorWidth);
      }
    };

    // Update on mount and when layout changes
    updateWidths();
    
    // Use ResizeObserver to detect container size changes
    const resizeObserver = new ResizeObserver(updateWidths);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => resizeObserver.disconnect();
  }, [editorWidthRatio, isLeftDrawerOpen, isRightDrawerOpen, leftDrawerWidth, rightDrawerWidth]);

  if (!currentProject) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="text-text-muted">Loading project...</div>
      </div>
    );
  }

  const editorWidth = calculatedEditorWidth;

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Top Bar */}
      <div className="h-11 border-b border-border bg-surface flex items-center pl-2 pr-3 flex-shrink-0">
        {/* Left section */}
        <div className="flex items-center gap-4">
          <button
            onClick={handleLogoClick}
            className="w-11 flex items-center justify-center hover:bg-surface-muted rounded-xs transition-colors duration-100"
            title="Back to projects"
          >
            <LoaderPinwheel className="w-5 h-5 text-text-muted" strokeWidth={1.5} />
          </button>
          <div className="flex items-center">
            {['File', 'Edit', 'Insert', 'View', 'Format', 'Help'].map((item) => (
              <button
                key={item}
                className="px-2.5 py-1 text-sm text-text-muted hover:text-text hover:bg-surface-muted rounded-xs transition-colors duration-100"
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Center section - Project name */}
        <div className="flex-1 flex items-center justify-center">
          <ProjectDropdown
            onDownloadPdf={handleDownloadPdf}
            onDownloadSource={handleDownloadSource}
          />
        </div>

        {/* Right section */}
        <div className="flex items-center gap-1">
          <button className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-xs transition-colors duration-100" title="History">
            <ClockIcon className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <button className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-xs transition-colors duration-100" title="Layout">
            <LayoutIcon className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <button className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-xs transition-colors duration-100" title="Share">
            <Share2 className="w-4 h-4" strokeWidth={1.5} />
          </button>
          <div className="w-px h-5 bg-border mx-1.5" />
          <button
            onClick={() => {
              const assistantInLeft = leftSidebarItems.some(item => item.id === 'assistant');
              handleSidebarItemClick('assistant', assistantInLeft ? 'left' : 'right');
            }}
            className="flex items-center gap-1.5 h-7 px-3 text-sm font-medium text-accent bg-accent-muted hover:bg-accent-surface border border-accent/40 hover:border-accent/60 rounded-sharp transition-all duration-100 shadow-[0_0_0_1px_rgba(13,153,255,0.1),0_0_8px_rgba(13,153,255,0.1)] hover:shadow-[0_0_0_1px_rgba(13,153,255,0.2),0_0_12px_rgba(13,153,255,0.15)]"
          >
            <SparklesIcon className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Assistant</span>
          </button>
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Vertical Sidebar */}
        {leftSidebarItems.length > 0 && (
          <div className="w-14 bg-surface border-r border-border flex flex-col items-center py-2 flex-shrink-0">
            <div className="flex-1 flex flex-col items-center gap-2">
              {leftSidebarItems.map((item, index) => (
                <button
                  key={item.id}
                  draggable
                  onDragStart={() => handleDragStart(index, 'left')}
                  onDragOver={(e) => handleDragOver(e, index, 'left')}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleSidebarItemClick(item.id, 'left')}
                  onContextMenu={(e) => handleContextMenu(e, item.id, 'left')}
                  className={`w-8 h-8 flex items-center justify-center rounded-md transition-all duration-100 cursor-move ${
                    activeLeftSidebarItem === item.id && isLeftDrawerOpen
                      ? 'bg-accent-muted text-accent'
                      : 'text-text-muted hover:bg-surface-muted hover:text-text'
                  }`}
                  title={item.label}
                >
                  {item.icon}
                </button>
              ))}
            </div>

            <div className="flex flex-col items-center gap-2 pt-2 mt-2">
              <button
                onClick={() => handleSidebarItemClick('help', 'left')}
                className="w-8 h-8 flex items-center justify-center rounded-md transition-colors duration-100 text-text-muted hover:bg-surface-muted hover:text-text"
                title="Help"
              >
                <HelpCircleIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </button>
              <button
                onClick={() => handleSidebarItemClick('settings', 'left')}
                className="w-8 h-8 flex items-center justify-center rounded-md transition-colors duration-100 text-text-muted hover:bg-surface-muted hover:text-text"
                title="Settings"
              >
                <SettingsIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Left Drawer Panel */}
        <div
          className="flex-shrink-0 flex flex-col bg-surface border-r border-border sidebar-drawer overflow-hidden"
          style={{ 
            width: isLeftDrawerOpen ? `${leftDrawerWidth}px` : '0px',
            display: activeLeftSidebarItem ? 'flex' : 'none'
          }}
        >
          {isLeftDrawerOpen && activeLeftSidebarItem && (
            <div className="flex-1 overflow-auto sidebar-content">
              {activeLeftSidebarItem === 'files' && (
                <FilesPanel 
                  onOutlineItemClick={(lineNumber) => {
                    editorRef.current?.revealLine(lineNumber);
                    editorRef.current?.focus();
                  }}
                  onClose={() => setIsLeftDrawerOpen(false)}
                />
              )}
              {activeLeftSidebarItem === 'search' && (
                <FindReplacePanel
                  files={currentProject.files.filter(f => f.type === 'file').map(f => ({
                    id: f.id,
                    name: f.name,
                    content: f.content || '',
                  }))}
                  currentFileId={currentFile?.id || ''}
                  onClose={() => setIsLeftDrawerOpen(false)}
                  onResultClick={(_fileId, lineNumber) => {
                    editorRef.current?.revealLine(lineNumber);
                    editorRef.current?.focus();
                  }}
                  onReplace={(fileId, lineNumber, newText) => {
                    const file = currentProject.files.find(f => f.id === fileId);
                    if (file && file.content) {
                      const lines = file.content.split('\n');
                      lines[lineNumber - 1] = newText;
                      updateFileContent(file.path, lines.join('\n'));
                    }
                  }}
                  onReplaceAll={(replacements) => {
                    // Group replacements by file to batch updates
                    const byFile = new Map<string, Array<{ lineNumber: number; newText: string }>>();
                    for (const r of replacements) {
                      const existing = byFile.get(r.fileId) || [];
                      existing.push({ lineNumber: r.lineNumber, newText: r.newText });
                      byFile.set(r.fileId, existing);
                    }

                    // Apply all replacements per file in one update
                    for (const [fileId, fileReplacements] of byFile) {
                      const file = currentProject.files.find(f => f.id === fileId);
                      if (file && file.content) {
                        const lines = file.content.split('\n');
                        for (const { lineNumber, newText } of fileReplacements) {
                          lines[lineNumber - 1] = newText;
                        }
                        updateFileContent(file.path, lines.join('\n'));
                      }
                    }
                  }}
                />
              )}
              {activeLeftSidebarItem === 'references' && (
                <div className="p-4 text-sm text-text-muted">
                  References panel placeholder
                </div>
              )}
              {activeLeftSidebarItem === 'git' && (
                <div className="p-4 text-sm text-text-muted">
                  Git panel placeholder
                </div>
              )}
              {activeLeftSidebarItem === 'comments' && (
                <div className="p-4 text-sm text-text-muted">
                  Comments panel placeholder
                </div>
              )}
              {activeLeftSidebarItem === 'assistant' && (
                <AiChatPanel ref={aiChatPanelRef} editorValue={editorValue} setEditorValue={handleEditorChange} />
              )}
            </div>
          )}
        </div>

        {isLeftDrawerOpen && <ResizableSplitter onDrag={handleDrawerResize} />}

        {/* Center content area - Editor and Preview */}
        <div ref={containerRef} className="flex-1 min-w-0 flex">
          {/* Left Panel: Editor */}
          <div
            className={`editor-pane flex-shrink-0 flex flex-col bg-surface ${isDraggingEditorSplitter ? 'dragging' : ''}`}
            style={{ width: `${editorWidth}px` }}
          >
            {/* Editor Ribbon - always show but disable for non-.tex files */}
            <EditorRibbon
              onUndo={handleUndo}
              onRedo={handleRedo}
              onTextStyleChange={handleTextStyleChange}
              onBold={handleBold}
              onItalic={handleItalic}
              onBulletList={handleBulletList}
              onNumberedList={handleNumberedList}
              onInsertEquation={handleInsertEquation}
              onInsertSymbol={handleInsertSymbol}
              onSettings={handleEditorSettings}
              onFindReplace={handleFindReplace}
              canUndo={canUndo}
              canRedo={canRedo}
              currentTextStyle={currentTextStyle}
              disabled={!isTexFile}
            />

            {/* Breadcrumb */}
            {currentFile && <EditorBreadcrumb fileName={currentFile.name} />}

            <div className="flex-1 min-h-0 relative">
              <LatexEditor
                ref={editorRef}
                value={editorValue}
                onChange={handleEditorChange}
                onInlineEdit={handleOpenInlineEdit}
                onDiffAccept={handleEditorAccept}
                onDiffReject={handleEditorReject}
              />

              {/* Cursor-style Accept/Reject bar for editor diff */}
              {hasEditorDiff && (
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1.5 bg-surface border border-border rounded-md shadow-elevated z-10">
                  <button
                    onClick={handleEditorReject}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-text-muted hover:bg-surface-muted text-xs font-medium rounded transition-colors"
                  >
                    <span className="opacity-80">Reject</span>
                    <span className="text-2xs opacity-50 ml-1">⌘⌫</span>
                  </button>
                  <button
                    onClick={handleEditorAccept}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 bg-success hover:bg-success/90 text-white text-xs font-medium rounded transition-colors"
                  >
                    <span>Accept</span>
                    <span className="text-2xs opacity-70 ml-1">⌘↵</span>
                  </button>
                </div>
              )}
            </div>

            {compileError && (
              <ErrorPanel
                error={compileError}
                onDismiss={clearError}
              />
            )}
          </div>

          {/* Resizable splitter between editor and preview */}
          <ResizableSplitter 
            onDrag={handleEditorPreviewResize} 
            onDragStart={handleEditorPreviewDragStart}
            onDragEnd={handleEditorPreviewDragEnd}
          />

          {/* Right Panel: PDF preview */}
          <div className={`pdf-preview-pane flex-1 min-w-0 flex flex-col bg-background ${isDraggingEditorSplitter ? 'dragging' : ''}`}>
            <PdfPreview
              pdfUrl={pdfUrl}
              isCompiling={isCompiling}
              onCompile={triggerCompile}
            />
          </div>
        </div>

        {/* Right Drawer Panel */}
        {isRightDrawerOpen && <ResizableSplitter onDrag={handleRightDrawerResize} />}
        
        <div
          className="flex-shrink-0 flex flex-col bg-surface border-l border-border sidebar-drawer overflow-hidden"
          style={{ 
            width: isRightDrawerOpen ? `${rightDrawerWidth}px` : '0px',
            display: activeRightSidebarItem ? 'flex' : 'none'
          }}
        >
          {isRightDrawerOpen && activeRightSidebarItem && (
            <div className="flex-1 overflow-auto sidebar-content">
              {activeRightSidebarItem === 'files' && (
                <FilesPanel 
                  onOutlineItemClick={(lineNumber) => {
                    editorRef.current?.revealLine(lineNumber);
                    editorRef.current?.focus();
                  }}
                  onClose={() => setIsRightDrawerOpen(false)}
                />
              )}
              {activeRightSidebarItem === 'search' && (
                <FindReplacePanel
                  files={currentProject.files.filter(f => f.type === 'file').map(f => ({
                    id: f.id,
                    name: f.name,
                    content: f.content || '',
                  }))}
                  currentFileId={currentFile?.id || ''}
                  onClose={() => setIsRightDrawerOpen(false)}
                  onResultClick={(_fileId, lineNumber) => {
                    editorRef.current?.revealLine(lineNumber);
                    editorRef.current?.focus();
                  }}
                  onReplace={(fileId, lineNumber, newText) => {
                    const file = currentProject.files.find(f => f.id === fileId);
                    if (file && file.content) {
                      const lines = file.content.split('\n');
                      lines[lineNumber - 1] = newText;
                      updateFileContent(file.path, lines.join('\n'));
                    }
                  }}
                  onReplaceAll={(replacements) => {
                    // Group replacements by file to batch updates
                    const byFile = new Map<string, Array<{ lineNumber: number; newText: string }>>();
                    for (const r of replacements) {
                      const existing = byFile.get(r.fileId) || [];
                      existing.push({ lineNumber: r.lineNumber, newText: r.newText });
                      byFile.set(r.fileId, existing);
                    }

                    // Apply all replacements per file in one update
                    for (const [fileId, fileReplacements] of byFile) {
                      const file = currentProject.files.find(f => f.id === fileId);
                      if (file && file.content) {
                        const lines = file.content.split('\n');
                        for (const { lineNumber, newText } of fileReplacements) {
                          lines[lineNumber - 1] = newText;
                        }
                        updateFileContent(file.path, lines.join('\n'));
                      }
                    }
                  }}
                />
              )}
              {activeRightSidebarItem === 'references' && (
                <div className="p-4 text-sm text-text-muted">
                  References panel placeholder
                </div>
              )}
              {activeRightSidebarItem === 'git' && (
                <div className="p-4 text-sm text-text-muted">
                  Git panel placeholder
                </div>
              )}
              {activeRightSidebarItem === 'comments' && (
                <div className="p-4 text-sm text-text-muted">
                  Comments panel placeholder
                </div>
              )}
              {activeRightSidebarItem === 'assistant' && (
                <AiChatPanel ref={aiChatPanelRef} editorValue={editorValue} setEditorValue={handleEditorChange} />
              )}
            </div>
          )}
        </div>

        {/* Right Vertical Sidebar */}
        {rightSidebarItems.length > 0 && (
          <div className="w-14 bg-surface border-l border-border flex flex-col items-center py-2 flex-shrink-0">
            <div className="flex-1 flex flex-col items-center gap-2">
              {rightSidebarItems.map((item, index) => (
                <button
                  key={item.id}
                  draggable
                  onDragStart={() => handleDragStart(index, 'right')}
                  onDragOver={(e) => handleDragOver(e, index, 'right')}
                  onDragEnd={handleDragEnd}
                  onClick={() => handleSidebarItemClick(item.id, 'right')}
                  onContextMenu={(e) => handleContextMenu(e, item.id, 'right')}
                  className={`w-8 h-8 flex items-center justify-center rounded-md transition-all duration-100 cursor-move ${
                    activeRightSidebarItem === item.id && isRightDrawerOpen
                      ? 'bg-accent-muted text-accent'
                      : 'text-text-muted hover:bg-surface-muted hover:text-text'
                  }`}
                  title={item.label}
                >
                  {item.icon}
                </button>
              ))}
            </div>

            <div className="flex flex-col items-center gap-2 pt-2 mt-2">
              <button
                onClick={() => handleSidebarItemClick('help', 'right')}
                className="w-8 h-8 flex items-center justify-center rounded-md transition-colors duration-100 text-text-muted hover:bg-surface-muted hover:text-text"
                title="Help"
              >
                <HelpCircleIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </button>
              <button
                onClick={() => handleSidebarItemClick('settings', 'right')}
                className="w-8 h-8 flex items-center justify-center rounded-md transition-colors duration-100 text-text-muted hover:bg-surface-muted hover:text-text"
                title="Settings"
              >
                <SettingsIcon className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Edit Modal */}
      <InlineEditModal
        isOpen={isInlineEditOpen}
        onClose={handleCloseInlineEdit}
        selectedCode={inlineEditSelection?.selectedText ?? ''}
        fullDocument={editorValue}
        selectionRange={
          inlineEditSelection
            ? {
                startLine: inlineEditSelection.startLine,
                endLine: inlineEditSelection.endLine,
                startColumn: inlineEditSelection.startColumn,
                endColumn: inlineEditSelection.endColumn,
              }
            : null
        }
        onShowDiff={handleShowDiff}
        onAccept={handleAcceptEdit}
        onReject={handleRejectEdit}
        onClearDiff={handleClearDiff}
        onInsertViewZone={handleInsertViewZone}
        onRemoveViewZone={handleRemoveViewZone}
      />

      {/* Settings Modal */}
      <Modal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title="Settings"
        width="600px"
        height="500px"
      >
        <SettingsPanel
          theme={theme}
          onThemeChange={handleThemeChange}
        />
      </Modal>

      {/* Help Modal */}
      <Modal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title="Help"
        width="500px"
      >
        <HelpModal />
      </Modal>

      {/* Context Menu */}
      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={handleCloseContextMenu}
          />
          <div
            className="fixed bg-surface border border-border rounded-md shadow-lg z-50 py-1 min-w-[160px]"
            style={{
              left: contextMenu.x,
              top: contextMenu.y,
            }}
          >
            <button
              onClick={handleMoveToOtherSide}
              className="w-full text-left px-4 h-9 text-sm text-text hover:bg-surface-muted transition-colors duration-75 flex items-center"
            >
              Move to {contextMenu.side === 'left' ? 'Right' : 'Left'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// Wrapper component that provides the pending changes context
function EditorView() {
  return (
    <PendingChangesProvider>
      <EditorViewInner />
    </PendingChangesProvider>
  );
}

export default EditorView;
