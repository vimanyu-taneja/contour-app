/**
 * PdfPreview.tsx
 * 
 * PDF document viewer.
 * Clean, focused preview pane.
 * 
 * Uses native scrolling for panning (like Overleaf).
 * Pinch-to-zoom on trackpad triggers Ctrl+wheel, which we intercept for zoom.
 */

import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from './components/ui';
import { ChevronDown } from 'lucide-react';

pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

interface PdfPreviewProps {
  pdfUrl: string | null;
  isCompiling: boolean;
  onCompile: () => void;
}

// Compile mode settings types
type AutoCompileMode = 'on' | 'off';
type CompileMode = 'normal' | 'fast';
type SyntaxCheckMode = 'check' | 'nocheck';
type ErrorHandlingMode = 'stopOnFirstError' | 'tryDespiteErrors';

// Zoom constants (from Overleaf)
const SCALE_FACTOR_DIVISOR = 20;
const MAX_SCALE_FACTOR = 1.2;
const MIN_ZOOM = 0.1; // 10%
const MAX_ZOOM = 9.99; // 999%

// Preset zoom levels
const ZOOM_PRESETS = [0.5, 0.75, 1.0, 1.5, 2.0, 4.0];

function PdfPreview({ pdfUrl, isCompiling, onCompile }: PdfPreviewProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1.0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInputValue, setPageInputValue] = useState<string>('1');
  const [isZoomDropdownOpen, setIsZoomDropdownOpen] = useState<boolean>(false);
  const [customZoomInput, setCustomZoomInput] = useState<string>('');
  const [isPresentationMode, setIsPresentationMode] = useState<boolean>(false);
  const [fitMode, setFitMode] = useState<'none' | 'width' | 'height'>('none');
  
  // Compile settings
  const [isCompileDropdownOpen, setIsCompileDropdownOpen] = useState<boolean>(false);
  const [autoCompile, setAutoCompile] = useState<AutoCompileMode>('off');
  const [compileMode, setCompileMode] = useState<CompileMode>('normal');
  const [syntaxCheck, setSyntaxCheck] = useState<SyntaxCheckMode>('check');
  const [errorHandling, setErrorHandling] = useState<ErrorHandlingMode>('tryDespiteErrors');
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const isZoomingRef = useRef(false);
  const isScrollingRef = useRef(false);
  const scrollingTimeoutRef = useRef<number | null>(null);
  const isJumpingRef = useRef(false);
  const pageInputRef = useRef<HTMLInputElement>(null);
  const isPageInputFocusedRef = useRef(false);
  const zoomDropdownRef = useRef<HTMLDivElement>(null);
  const compileDropdownRef = useRef<HTMLDivElement>(null);
  const customZoomInputRef = useRef<HTMLInputElement>(null);
  // Pending zoom info for RAF-based updates
  const pendingZoomRef = useRef<{ newZoom: number; scrollDelta: { x: number; y: number } } | null>(null);
  const rafIdRef = useRef<number | null>(null);

  function onDocumentLoadSuccess({ numPages }: { numPages: number }) {
    setNumPages(numPages);
    setError(null);
    setZoom(1.0);
    setCurrentPage(1);
    setPageInputValue('1');
  }

  function onDocumentLoadError(error: Error) {
    setError(error.message);
  }

  function handleDownload() {
    if (!pdfUrl) return;
    
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = 'document.pdf';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleZoomIn() {
    setZoom(prev => Math.min(MAX_ZOOM, prev * 1.25));
    setFitMode('none');
  }

  function handleZoomOut() {
    setZoom(prev => Math.max(MIN_ZOOM, prev / 1.25));
    setFitMode('none');
  }

  function setZoomValue(newZoom: number) {
    const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom));
    setZoom(clampedZoom);
  }

  function calculateFitToWidth(): number | null {
    if (!scrollContainerRef.current || !pageRefs.current.get(currentPage)) return null;
    
    const container = scrollContainerRef.current;
    const currentPageElement = pageRefs.current.get(currentPage);
    if (!currentPageElement) return null;

    const pageCanvas = currentPageElement.querySelector('.react-pdf__Page__canvas') as HTMLCanvasElement;
    if (!pageCanvas) return null;

    const currentPageWidth = pageCanvas.width / window.devicePixelRatio;
    const naturalPageWidth = currentPageWidth / zoom;
    const containerWidth = container.clientWidth - 48;
    
    return containerWidth / naturalPageWidth;
  }

  function calculateFitToHeight(): number | null {
    if (!scrollContainerRef.current || !pageRefs.current.get(currentPage)) return null;
    
    const container = scrollContainerRef.current;
    const currentPageElement = pageRefs.current.get(currentPage);
    if (!currentPageElement) return null;

    const pageCanvas = currentPageElement.querySelector('.react-pdf__Page__canvas') as HTMLCanvasElement;
    if (!pageCanvas) return null;

    const currentPageHeight = pageCanvas.height / window.devicePixelRatio;
    const naturalPageHeight = currentPageHeight / zoom;
    const containerHeight = container.clientHeight - 48;
    
    return containerHeight / naturalPageHeight;
  }

  function handleFitToWidth() {
    if (fitMode === 'width') {
      // Toggle off
      setFitMode('none');
    } else {
      // Toggle on
      setFitMode('width');
      const newZoom = calculateFitToWidth();
      if (newZoom) setZoomValue(newZoom);
    }
    setIsZoomDropdownOpen(false);
  }

  function handleFitToHeight() {
    if (fitMode === 'height') {
      // Toggle off
      setFitMode('none');
    } else {
      // Toggle on
      setFitMode('height');
      const newZoom = calculateFitToHeight();
      if (newZoom) setZoomValue(newZoom);
    }
    setIsZoomDropdownOpen(false);
  }

  function handleSetPresetZoom(presetZoom: number) {
    setZoomValue(presetZoom);
    setFitMode('none');
    setIsZoomDropdownOpen(false);
  }

  function handleCustomZoomChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value;
    // Only allow digits
    const numericValue = value.replace(/\D/g, '');
    setCustomZoomInput(numericValue);
  }

  function handleCustomZoomSubmit() {
    if (customZoomInput === '') {
      return; // Don't close dropdown if input is empty
    }

    let zoomPercent = parseInt(customZoomInput, 10);
    
    // Clamp between 10% and 999%
    if (zoomPercent < 10) zoomPercent = 10;
    if (zoomPercent > 999) zoomPercent = 999;
    
    setZoomValue(zoomPercent / 100);
    setFitMode('none');
    setCustomZoomInput('');
    setIsZoomDropdownOpen(false);
  }

  function handleCustomZoomKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCustomZoomSubmit();
    }
  }

  function enterPresentationMode() {
    setIsPresentationMode(true);
    setCurrentPage(1);
    setPageInputValue('1');
    jumpToPage(1);
  }

  function exitPresentationMode() {
    setIsPresentationMode(false);
  }

  // Track current page based on scroll position
  const updateCurrentPage = useCallback(() => {
    if (isJumpingRef.current || !numPages || !scrollContainerRef.current) return;
    
    const container = scrollContainerRef.current;
    const containerTop = container.scrollTop;
    const containerHeight = container.clientHeight;
    const viewportCenter = containerTop + containerHeight / 2;

    // Find which page is most visible in the viewport
    let bestPage = 1;
    let minDistance = Infinity;

    for (let i = 1; i <= numPages; i++) {
      const pageElement = pageRefs.current.get(i);
      if (!pageElement) continue;

      const pageRect = pageElement.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const pageTop = pageRect.top - containerRect.top + container.scrollTop;
      const pageBottom = pageTop + pageRect.height;
      const pageCenter = (pageTop + pageBottom) / 2;

      const distance = Math.abs(viewportCenter - pageCenter);
      if (distance < minDistance) {
        minDistance = distance;
        bestPage = i;
      }
    }

    if (bestPage !== currentPage) {
      setCurrentPage(bestPage);
      // Only update input value if input is not focused (user is not typing)
      if (!isPageInputFocusedRef.current) {
        setPageInputValue(bestPage.toString());
      }
    }
  }, [numPages, currentPage]);

  // Jump to a specific page
  const jumpToPage = useCallback((targetPage: number) => {
    if (!numPages || !scrollContainerRef.current) return;

    // Clamp page number
    let page = targetPage;
    if (page > numPages) {
      page = numPages;
    } else if (page <= 1) {
      page = 1;
    }

    const pageElement = pageRefs.current.get(page);
    if (!pageElement) {
      // If page element not found, wait a bit and try again
      setTimeout(() => jumpToPage(page), 100);
      return;
    }

    isJumpingRef.current = true;
    const container = scrollContainerRef.current;
    const containerRect = container.getBoundingClientRect();
    const pageRect = pageElement.getBoundingClientRect();
    
    // Calculate scroll position: page top relative to container top, plus current scroll
    const scrollTop = pageRect.top - containerRect.top + container.scrollTop;

    container.scrollTo({
      top: scrollTop,
      behavior: 'smooth',
    });

    setCurrentPage(page);
    setPageInputValue(page.toString());

    // Reset jumping flag after scroll completes
    setTimeout(() => {
      isJumpingRef.current = false;
    }, 500);
  }, [numPages]);

  // Handle page input change - only allow numeric characters
  const handlePageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Only allow digits, remove any non-numeric characters
    const numericValue = value.replace(/\D/g, '');
    setPageInputValue(numericValue);
  };

  // Handle page input submit (Enter key or blur)
  const handlePageInputSubmit = () => {
    const pageNum = parseInt(pageInputValue, 10);
    if (!isNaN(pageNum) && pageNum > 0) {
      jumpToPage(pageNum);
    } else {
      // Reset to current page if invalid
      setPageInputValue(currentPage.toString());
    }
  };

  // Handle page input key press
  const handlePageInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handlePageInputSubmit();
    }
  };

  // Apply pending zoom update (called from RAF)
  const applyPendingZoom = useCallback(() => {
    const container = scrollContainerRef.current;
    const pending = pendingZoomRef.current;
    
    if (!container || !pending) return;
    
    // Apply zoom
    setZoom(pending.newZoom);
    
    // Apply scroll adjustment to center on cursor
    container.scrollBy({
      left: pending.scrollDelta.x,
      top: pending.scrollDelta.y,
      behavior: 'instant',
    });
    
    // Clear pending and allow next zoom
    pendingZoomRef.current = null;
    rafIdRef.current = null;
    
    // Reset zooming flag after a short delay (Overleaf uses 5ms)
    setTimeout(() => {
      isZoomingRef.current = false;
    }, 5);
  }, []);

  // Perform zoom centered on cursor position (Overleaf approach)
  // Uses ref-based throttling to coalesce rapid pinch events
  const performZoom = useCallback((event: WheelEvent, currentZoom: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const scrollMagnitude = Math.abs(event.deltaY);
    const scaleFactorMagnitude = Math.min(
      1 + scrollMagnitude / SCALE_FACTOR_DIVISOR,
      MAX_SCALE_FACTOR
    );
    
    const scaleChangeDirection = Math.sign(event.deltaY);
    const approximateScaleFactor = scaleChangeDirection < 0
      ? scaleFactorMagnitude
      : 1 / scaleFactorMagnitude;

    // Calculate new zoom based on current zoom (use pending if available for cumulative effect)
    const baseZoom = pendingZoomRef.current?.newZoom ?? currentZoom;
    const newZoom = Math.round(
      Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, baseZoom * approximateScaleFactor)) * 100
    ) / 100;
    
    const exactScaleFactor = newZoom / currentZoom;

    // Center zoom on mouse position
    const containerRect = container.getBoundingClientRect();
    const currentMouseX = event.clientX - containerRect.left;
    const currentMouseY = event.clientY - containerRect.top;

    // Store pending zoom info (cumulative scroll deltas)
    const existingDelta = pendingZoomRef.current?.scrollDelta ?? { x: 0, y: 0 };
    pendingZoomRef.current = {
      newZoom,
      scrollDelta: {
        x: currentMouseX * exactScaleFactor - currentMouseX + existingDelta.x,
        y: currentMouseY * exactScaleFactor - currentMouseY + existingDelta.y,
      },
    };

    // Schedule RAF if not already scheduled
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(applyPendingZoom);
    }
  }, [applyPendingZoom]);

  // Handle wheel events for zoom (Overleaf approach)
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !pdfUrl) return;

    // Capture current zoom for closure
    const currentZoom = zoom;

    const handleWheel = (event: WheelEvent) => {
      // Only intercept Ctrl/Cmd + wheel (trackpad pinch sends ctrlKey=true)
      if ((event.metaKey || event.ctrlKey) && !isScrollingRef.current) {
        event.preventDefault();
        
        // Throttle zoom events using ref flag (Overleaf approach)
        // This coalesces rapid pinch events into batched updates
        if (!isZoomingRef.current) {
          isZoomingRef.current = true;
          performZoom(event, currentZoom);
        }
      } else {
        // Track scrolling state to prevent accidental zoom during momentum scroll
        isScrollingRef.current = true;
        
        if (scrollingTimeoutRef.current) {
          clearTimeout(scrollingTimeoutRef.current);
        }
        
        scrollingTimeoutRef.current = window.setTimeout(() => {
          isScrollingRef.current = false;
        }, 100);
      }
    };

    // Use passive: false to allow preventDefault for zoom
    container.addEventListener('wheel', handleWheel, { passive: false });
    
    return () => {
      container.removeEventListener('wheel', handleWheel);
      if (scrollingTimeoutRef.current) {
        clearTimeout(scrollingTimeoutRef.current);
      }
    };
  }, [pdfUrl, zoom, performZoom]);

  // Prevent Safari gesture events (pinch zoom)
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    container.addEventListener('gesturestart', preventGesture);
    container.addEventListener('gesturechange', preventGesture);
    
    return () => {
      container.removeEventListener('gesturestart', preventGesture);
      container.removeEventListener('gesturechange', preventGesture);
    };
  }, []);

  // Reset zoom when PDF is cleared
  useEffect(() => {
    if (pdfUrl === null) {
      setZoom(1.0);
      setCurrentPage(1);
      setPageInputValue('1');
    }
  }, [pdfUrl]);

  // Cleanup RAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isZoomDropdownOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (zoomDropdownRef.current && !zoomDropdownRef.current.contains(event.target as Node)) {
        setIsZoomDropdownOpen(false);
        setCustomZoomInput('');
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isZoomDropdownOpen]);

  // Close compile dropdown when clicking outside
  useEffect(() => {
    if (!isCompileDropdownOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (compileDropdownRef.current && !compileDropdownRef.current.contains(event.target as Node)) {
        setIsCompileDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCompileDropdownOpen]);

  // Handle keyboard shortcuts for zoom and presentation mode
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const isMac = navigator.platform.includes('Mac');
      const ctrlOrCmd = isMac ? e.metaKey : e.ctrlKey;

      // Presentation mode: Escape to exit
      if (isPresentationMode && e.key === 'Escape') {
        e.preventDefault();
        exitPresentationMode();
        return;
      }

      // Presentation mode: Arrow keys for navigation
      if (isPresentationMode) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          jumpToPage(currentPage - 1);
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          jumpToPage(currentPage + 1);
          return;
        }
      }

      // Only handle shortcuts when PDF is loaded
      if (!pdfUrl) return;

      // Zoom in: Cmd/Ctrl + Plus or Cmd/Ctrl + =
      if (ctrlOrCmd && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        handleZoomIn();
        return;
      }

      // Zoom out: Cmd/Ctrl + Minus
      if (ctrlOrCmd && e.key === '-') {
        e.preventDefault();
        handleZoomOut();
        return;
      }

      // Fit to width: Cmd/Ctrl + 0
      if (ctrlOrCmd && e.key === '0') {
        e.preventDefault();
        handleFitToWidth();
        return;
      }

      // Fit to height: Cmd/Ctrl + 9
      if (ctrlOrCmd && e.key === '9') {
        e.preventDefault();
        handleFitToHeight();
        return;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pdfUrl, isPresentationMode, currentPage, jumpToPage, zoom]);

  // Handle fullscreen changes
  useEffect(() => {
    function handleFullscreenChange() {
      if (!document.fullscreenElement) {
        setIsPresentationMode(false);
      }
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Watch for container resize and reapply fit mode
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || fitMode === 'none' || !pdfUrl) return;

    const resizeObserver = new ResizeObserver(() => {
      // Reapply the fit mode when container size changes
      if (fitMode === 'width') {
        const newZoom = calculateFitToWidth();
        if (newZoom) setZoomValue(newZoom);
      } else if (fitMode === 'height') {
        const newZoom = calculateFitToHeight();
        if (newZoom) setZoomValue(newZoom);
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
    };
  }, [fitMode, pdfUrl, currentPage, zoom]);

  // Enter/exit fullscreen when presentation mode changes
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (isPresentationMode) {
      // Enter fullscreen
      if (container.requestFullscreen) {
        container.requestFullscreen().catch(err => {
          console.error('Failed to enter fullscreen:', err);
          setIsPresentationMode(false);
        });
      }
    } else {
      // Exit fullscreen
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(err => {
          console.error('Failed to exit fullscreen:', err);
        });
      }
    }
  }, [isPresentationMode]);

  // Track scroll position to update current page
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !numPages) return;

    const handleScroll = () => {
      updateCurrentPage();
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    
    return () => {
      container.removeEventListener('scroll', handleScroll);
    };
  }, [numPages, updateCurrentPage]);

  // Update current page when pages are rendered or zoom changes
  useEffect(() => {
    if (numPages) {
      // Small delay to ensure pages are rendered
      const timeout = setTimeout(() => {
        updateCurrentPage();
      }, 100);
      return () => clearTimeout(timeout);
    }
  }, [numPages, zoom, updateCurrentPage]);

  if (pdfUrl === null) {
    return (
      <div className="flex-1 min-h-0 flex flex-col bg-surface-muted">
        {/* Ribbon with controls */}
        <div className="h-11 px-3 flex items-center justify-between gap-2 border-b border-border bg-surface">
          <div className="flex items-center gap-2">
            <div className="relative flex">
              <button
                onClick={onCompile}
                disabled={isCompiling}
                className="flex items-center gap-1 h-7 px-3 pr-2 text-sm font-medium text-text bg-surface border border-border hover:bg-surface-muted rounded-l-sharp transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isCompiling ? 'Recompiling' : 'Recompile'}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsCompileDropdownOpen(!isCompileDropdownOpen);
                }}
                disabled={isCompiling}
                className="h-7 w-6 flex items-center justify-center border border-l-0 border-border hover:bg-surface-muted rounded-r-sharp transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title="Compile options"
              >
                <ChevronDown className="w-3 h-3" />
              </button>

              {/* Compile dropdown menu */}
              {isCompileDropdownOpen && (
                <div
                  ref={compileDropdownRef}
                  className="absolute left-0 top-full mt-1 w-64 bg-surface border border-border rounded-sharp shadow-lg z-50 py-1"
                >
                  {/* Auto compile */}
                  <div className="px-3 py-1.5">
                    <p className="text-xs font-medium text-text-muted mb-2">Auto compile</p>
                  </div>
                  <button
                    onClick={() => {
                      setAutoCompile('on');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>On</span>
                    {autoCompile === 'on' && <span className="text-accent">✓</span>}
                  </button>
                  <button
                    onClick={() => {
                      setAutoCompile('off');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Off</span>
                    {autoCompile === 'off' && <span className="text-accent">✓</span>}
                  </button>

                  <div className="border-t border-border my-1" />

                  {/* Compile mode */}
                  <div className="px-3 py-1.5">
                    <p className="text-xs font-medium text-text-muted mb-2">Compile mode</p>
                  </div>
                  <button
                    onClick={() => {
                      setCompileMode('normal');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Normal</span>
                    {compileMode === 'normal' && <span className="text-accent">✓</span>}
                  </button>
                  <button
                    onClick={() => {
                      setCompileMode('fast');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Fast [draft]</span>
                    {compileMode === 'fast' && <span className="text-accent">✓</span>}
                  </button>

                  <div className="border-t border-border my-1" />

                  {/* Syntax checks */}
                  <div className="px-3 py-1.5">
                    <p className="text-xs font-medium text-text-muted mb-2">Syntax checks</p>
                  </div>
                  <button
                    onClick={() => {
                      setSyntaxCheck('check');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Check syntax before compile</span>
                    {syntaxCheck === 'check' && <span className="text-accent">✓</span>}
                  </button>
                  <button
                    onClick={() => {
                      setSyntaxCheck('nocheck');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Don't check syntax</span>
                    {syntaxCheck === 'nocheck' && <span className="text-accent">✓</span>}
                  </button>

                  <div className="border-t border-border my-1" />

                  {/* Compile error handling */}
                  <div className="px-3 py-1.5">
                    <p className="text-xs font-medium text-text-muted mb-2">Compile error handling</p>
                  </div>
                  <button
                    onClick={() => {
                      setErrorHandling('stopOnFirstError');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Stop on first error</span>
                    {errorHandling === 'stopOnFirstError' && <span className="text-accent">✓</span>}
                  </button>
                  <button
                    onClick={() => {
                      setErrorHandling('tryDespiteErrors');
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                  >
                    <span>Try to compile despite errors</span>
                    {errorHandling === 'tryDespiteErrors' && <span className="text-accent">✓</span>}
                  </button>

                  <div className="border-t border-border my-1" />

                  {/* Stop compilation */}
                  <div className="px-3 py-1.5">
                    <p className="text-xs font-medium text-text-muted mb-2">Stop compilation</p>
                  </div>
                  <button
                    onClick={() => {
                      // TODO: Implement recompile from scratch
                      setIsCompileDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors"
                  >
                    <span>Recompile from scratch</span>
                  </button>
                </div>
              )}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownload}
              disabled={!pdfUrl}
            >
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
                  d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
                />
              </svg>
          </Button>
        </div>

        {/* Page number controls */}
        {numPages !== null && (
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => jumpToPage(currentPage - 1)}
                disabled={!pdfUrl || currentPage <= 1}
                title="Previous page"
              >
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
                    d="M4.5 15.75l7.5-7.5 7.5 7.5" 
                  />
                </svg>
              </Button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={() => jumpToPage(currentPage + 1)}
                disabled={!pdfUrl || currentPage >= numPages}
                title="Next page"
              >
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
                    d="M19.5 8.25l-7.5 7.5-7.5-7.5" 
                  />
                </svg>
              </Button>
              
              <input
                ref={pageInputRef}
                type="text"
                value={pageInputValue}
                onChange={handlePageInputChange}
                onFocus={() => {
                  isPageInputFocusedRef.current = true;
                }}
                onBlur={() => {
                  isPageInputFocusedRef.current = false;
                  handlePageInputSubmit();
                }}
                onKeyDown={handlePageInputKeyDown}
                className="w-10 px-1.5 py-0.5 text-xs text-text bg-surface border border-border rounded-sharp text-center focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                disabled={!pdfUrl}
              />
              <span className="text-xs text-text-muted">/</span>
              <span className="text-xs text-text-muted min-w-[1.5rem]">{numPages}</span>
            </div>
          </div>
        )}

        {/* Zoom controls */}
        <div className="flex items-center gap-2 relative">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleZoomOut}
            disabled={!pdfUrl}
          >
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
                d="M19.5 12h-15" 
              />
            </svg>
          </Button>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={handleZoomIn}
            disabled={!pdfUrl}
          >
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
                d="M12 4.5v15m7.5-7.5h-15" 
              />
            </svg>
          </Button>
          
          <button
            onClick={() => setIsZoomDropdownOpen(!isZoomDropdownOpen)}
            disabled={!pdfUrl}
            className="flex items-center gap-1 px-2 py-1 text-xs text-text-muted hover:bg-surface-muted rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="min-w-[3rem] text-right">
              {Math.round(zoom * 100)}%
            </span>
            <ChevronDown className="w-3 h-3" />
          </button>

          {/* Zoom dropdown menu */}
          {isZoomDropdownOpen && (
            <div
              ref={zoomDropdownRef}
              className="absolute right-0 top-full mt-1 w-56 bg-surface border border-border rounded-sharp shadow-lg z-50 py-1"
            >
              {/* Custom zoom input */}
              <div className="px-3 py-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <input
                    ref={customZoomInputRef}
                    type="text"
                    value={customZoomInput}
                    onChange={handleCustomZoomChange}
                    onKeyDown={handleCustomZoomKeyDown}
                    placeholder={Math.round(zoom * 100).toString()}
                    className="flex-1 px-2 py-1 text-sm text-text bg-surface border border-border rounded-sharp focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent text-left"
                    autoFocus
                  />
                  <span className="text-sm text-text-muted">%</span>
                </div>
              </div>

              {/* Zoom actions */}
              <button
                onClick={handleZoomIn}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <span>Zoom in</span>
                <span className="text-xs text-text-muted">⌘ +</span>
              </button>
              <button
                onClick={handleZoomOut}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <span>Zoom out</span>
                <span className="text-xs text-text-muted">⌘ -</span>
              </button>
              <button
                onClick={handleFitToWidth}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  {fitMode === 'width' && <span className="text-accent">✓</span>}
                  <span>Fit to width</span>
                </div>
                <span className="text-xs text-text-muted">⌘ 0</span>
              </button>
              <button
                onClick={handleFitToHeight}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  {fitMode === 'height' && <span className="text-accent">✓</span>}
                  <span>Fit to height</span>
                </div>
                <span className="text-xs text-text-muted">⌘ 9</span>
              </button>

              <div className="border-t border-border my-1" />

              <button
                onClick={enterPresentationMode}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors"
              >
                <span>Presentation mode</span>
              </button>

              <div className="border-t border-border my-1" />

              {/* Zoom presets */}
              <div className="px-3 py-1">
                <p className="text-2xs text-text-muted mb-1">Zoom to</p>
              </div>
              {ZOOM_PRESETS.map(preset => (
                <button
                  key={preset}
                  onClick={() => handleSetPresetZoom(preset)}
                  className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface-muted transition-colors"
                >
                  {Math.round(preset * 100)}%
                </button>
              ))}
            </div>
          )}
        </div>
        </div>

        {/* Empty state */}
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-sharp bg-surface-muted flex items-center justify-center">
              <svg 
                className="w-6 h-6 text-text-muted" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={1.5} 
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" 
                />
              </svg>
            </div>
            <p className="text-sm text-text-muted">
              No PDF yet
            </p>
            <p className="text-2xs text-text-muted mt-1">
              Compile your document to preview
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-surface-muted">
      {/* Ribbon with controls - hidden in presentation mode */}
      {!isPresentationMode && (
        <div className="h-11 px-3 flex items-center justify-between gap-2 border-b border-border bg-surface">
        <div className="flex items-center gap-2">
          <div className="relative flex">
            <button
              onClick={onCompile}
              disabled={isCompiling}
              className="flex items-center gap-1 h-7 px-3 pr-2 text-sm font-medium text-text bg-surface border border-border hover:bg-surface-muted rounded-l-sharp transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isCompiling ? 'Recompiling' : 'Recompile'}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIsCompileDropdownOpen(!isCompileDropdownOpen);
              }}
              disabled={isCompiling}
              className="h-7 w-6 flex items-center justify-center border border-l-0 border-border hover:bg-surface-muted rounded-r-sharp transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Compile options"
            >
              <ChevronDown className="w-3 h-3" />
            </button>

            {/* Compile dropdown menu */}
            {isCompileDropdownOpen && (
              <div
                ref={compileDropdownRef}
                className="absolute left-0 top-full mt-1 w-64 bg-surface border border-border rounded-sharp shadow-lg z-50 py-1"
              >
                {/* Auto compile */}
                <div className="px-3 py-1.5">
                  <p className="text-xs font-medium text-text-muted mb-2">Auto compile</p>
                </div>
                <button
                  onClick={() => {
                    setAutoCompile('on');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>On</span>
                  {autoCompile === 'on' && <span className="text-accent">✓</span>}
                </button>
                <button
                  onClick={() => {
                    setAutoCompile('off');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Off</span>
                  {autoCompile === 'off' && <span className="text-accent">✓</span>}
                </button>

                <div className="border-t border-border my-1" />

                {/* Compile mode */}
                <div className="px-3 py-1.5">
                  <p className="text-xs font-medium text-text-muted mb-2">Compile mode</p>
                </div>
                <button
                  onClick={() => {
                    setCompileMode('normal');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Normal</span>
                  {compileMode === 'normal' && <span className="text-accent">✓</span>}
                </button>
                <button
                  onClick={() => {
                    setCompileMode('fast');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Fast [draft]</span>
                  {compileMode === 'fast' && <span className="text-accent">✓</span>}
                </button>

                <div className="border-t border-border my-1" />

                {/* Syntax checks */}
                <div className="px-3 py-1.5">
                  <p className="text-xs font-medium text-text-muted mb-2">Syntax checks</p>
                </div>
                <button
                  onClick={() => {
                    setSyntaxCheck('check');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Check syntax before compile</span>
                  {syntaxCheck === 'check' && <span className="text-accent">✓</span>}
                </button>
                <button
                  onClick={() => {
                    setSyntaxCheck('nocheck');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Don't check syntax</span>
                  {syntaxCheck === 'nocheck' && <span className="text-accent">✓</span>}
                </button>

                <div className="border-t border-border my-1" />

                {/* Compile error handling */}
                <div className="px-3 py-1.5">
                  <p className="text-xs font-medium text-text-muted mb-2">Compile error handling</p>
                </div>
                <button
                  onClick={() => {
                    setErrorHandling('stopOnFirstError');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Stop on first error</span>
                  {errorHandling === 'stopOnFirstError' && <span className="text-accent">✓</span>}
                </button>
                <button
                  onClick={() => {
                    setErrorHandling('tryDespiteErrors');
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
                >
                  <span>Try to compile despite errors</span>
                  {errorHandling === 'tryDespiteErrors' && <span className="text-accent">✓</span>}
                </button>

                <div className="border-t border-border my-1" />

                {/* Stop compilation */}
                <div className="px-3 py-1.5">
                  <p className="text-xs font-medium text-text-muted mb-2">Stop compilation</p>
                </div>
                <button
                  onClick={() => {
                    // TODO: Implement recompile from scratch
                    setIsCompileDropdownOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors"
                >
                  <span>Recompile from scratch</span>
                </button>
              </div>
            )}
          </div>
          
          <Button
            variant="secondary"
            size="sm"
            onClick={handleDownload}
            disabled={!pdfUrl}
          >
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
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" 
              />
            </svg>
          </Button>
        </div>

        {/* Page number controls */}
        {numPages !== null && (
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => jumpToPage(currentPage - 1)}
                disabled={!pdfUrl || currentPage <= 1}
                title="Previous page"
              >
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
                    d="M4.5 15.75l7.5-7.5 7.5 7.5" 
                  />
                </svg>
              </Button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={() => jumpToPage(currentPage + 1)}
                disabled={!pdfUrl || currentPage >= numPages}
                title="Next page"
              >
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
                    d="M19.5 8.25l-7.5 7.5-7.5-7.5" 
                  />
                </svg>
              </Button>
              
              <input
                ref={pageInputRef}
                type="text"
                value={pageInputValue}
                onChange={handlePageInputChange}
                onFocus={() => {
                  isPageInputFocusedRef.current = true;
                }}
                onBlur={() => {
                  isPageInputFocusedRef.current = false;
                  handlePageInputSubmit();
                }}
                onKeyDown={handlePageInputKeyDown}
                className="w-10 px-1.5 py-0.5 text-xs text-text bg-surface border border-border rounded-sharp text-center focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                disabled={!pdfUrl}
              />
              <span className="text-xs text-text-muted">/</span>
              <span className="text-xs text-text-muted min-w-[1.5rem]">{numPages}</span>
            </div>
          </div>
        )}

        {/* Zoom controls */}
        <div className="flex items-center gap-2 relative">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleZoomOut}
            disabled={!pdfUrl}
          >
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
                d="M19.5 12h-15" 
              />
            </svg>
          </Button>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={handleZoomIn}
            disabled={!pdfUrl}
          >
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
                d="M12 4.5v15m7.5-7.5h-15" 
              />
            </svg>
          </Button>
          
          <button
            onClick={() => setIsZoomDropdownOpen(!isZoomDropdownOpen)}
            disabled={!pdfUrl}
            className="flex items-center gap-1 px-2 py-1 text-xs text-text-muted hover:bg-surface-muted rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="min-w-[3rem] text-right">
              {Math.round(zoom * 100)}%
            </span>
            <ChevronDown className="w-3 h-3" />
          </button>

          {/* Zoom dropdown menu */}
          {isZoomDropdownOpen && (
            <div
              ref={zoomDropdownRef}
              className="absolute right-0 top-full mt-1 w-56 bg-surface border border-border rounded-sharp shadow-lg z-50 py-1"
            >
              {/* Custom zoom input */}
              <div className="px-3 py-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <input
                    ref={customZoomInputRef}
                    type="text"
                    value={customZoomInput}
                    onChange={handleCustomZoomChange}
                    onKeyDown={handleCustomZoomKeyDown}
                    placeholder={Math.round(zoom * 100).toString()}
                    className="flex-1 px-2 py-1 text-sm text-text bg-surface border border-border rounded-sharp focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent text-left"
                    autoFocus
                  />
                  <span className="text-sm text-text-muted">%</span>
                </div>
              </div>

              {/* Zoom actions */}
              <button
                onClick={handleZoomIn}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <span>Zoom in</span>
                <span className="text-xs text-text-muted">⌘ +</span>
              </button>
              <button
                onClick={handleZoomOut}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <span>Zoom out</span>
                <span className="text-xs text-text-muted">⌘ -</span>
              </button>
              <button
                onClick={handleFitToWidth}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  {fitMode === 'width' && <span className="text-accent">✓</span>}
                  <span>Fit to width</span>
                </div>
                <span className="text-xs text-text-muted">⌘ 0</span>
              </button>
              <button
                onClick={handleFitToHeight}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  {fitMode === 'height' && <span className="text-accent">✓</span>}
                  <span>Fit to height</span>
                </div>
                <span className="text-xs text-text-muted">⌘ 9</span>
              </button>

              <div className="border-t border-border my-1" />

              <button
                onClick={enterPresentationMode}
                className="w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-muted transition-colors"
              >
                <span>Presentation mode</span>
              </button>

              <div className="border-t border-border my-1" />

              {/* Zoom presets */}
              <div className="px-3 py-1">
                <p className="text-2xs text-text-muted mb-1">Zoom to</p>
              </div>
              {ZOOM_PRESETS.map(preset => (
                <button
                  key={preset}
                  onClick={() => handleSetPresetZoom(preset)}
                  className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface-muted transition-colors"
                >
                  {Math.round(preset * 100)}%
                </button>
              ))}
            </div>
          )}
        </div>
        </div>
      )}

      {/* PDF preview area - uses native scrolling for panning */}
      <div 
        ref={scrollContainerRef}
        className={`flex-1 overflow-auto ${isPresentationMode ? 'bg-black' : ''}`}
        style={{ 
          // Prevent browser zoom on the scroll container
          touchAction: 'pan-x pan-y',
        }}
      >
        <div className={`p-6 inline-block min-w-full ${isPresentationMode ? 'flex items-center justify-center min-h-full' : ''}`}>
          <div className={`flex flex-col items-center ${isPresentationMode ? 'h-full justify-center' : ''}`}>
            <Document
              file={pdfUrl}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              loading={
                <div className="flex items-center justify-center py-12">
                  <div className="flex items-center gap-2 text-sm text-text-muted">
                    <span className="w-4 h-4 border-2 border-text-muted border-t-transparent rounded-full animate-spin" />
                    Loading PDF...
                  </div>
                </div>
              }
              className="shadow-medium rounded-sharp"
            >
              {numPages !== null && (isPresentationMode ? (
                // Presentation mode: show only current page
                <div
                  key={currentPage}
                  ref={(el) => {
                    if (el) {
                      pageRefs.current.set(currentPage, el);
                    } else {
                      pageRefs.current.delete(currentPage);
                    }
                  }}
                  className="mb-4 last:mb-0"
                >
                  <Page
                    pageNumber={currentPage}
                    scale={zoom}
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                  />
                </div>
              ) : (
                // Normal mode: show all pages
                Array.from({ length: numPages }, (_, i) => {
                  const pageNum = i + 1;
                  return (
                    <div
                      key={pageNum}
                      ref={(el) => {
                        if (el) {
                          pageRefs.current.set(pageNum, el);
                        } else {
                          pageRefs.current.delete(pageNum);
                        }
                      }}
                      className="mb-4 last:mb-0"
                    >
                      <Page
                        pageNumber={pageNum}
                        scale={zoom}
                        renderTextLayer={true}
                        renderAnnotationLayer={true}
                      />
                    </div>
                  );
                })
              ))}
            </Document>
            
            {error && (
              <div className="mt-4 px-3 py-2 bg-danger-surface rounded-sharp border border-danger/20">
                <p className="text-xs text-danger">
                  Error loading PDF: {error}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Presentation mode controls */}
        {isPresentationMode && numPages && (
          <>
            {/* Page counter */}
            <div className="fixed bottom-8 left-1/2 -translate-x-1/2 px-4 py-2 bg-black/80 backdrop-blur-sm rounded-lg border border-white/20 shadow-lg">
              <span className="text-base text-white font-medium">
                {currentPage} / {numPages}
              </span>
            </div>
            
            {/* Exit hint */}
            <div className="fixed top-4 right-4 px-3 py-1.5 bg-black/60 backdrop-blur-sm rounded-lg border border-white/10">
              <span className="text-xs text-white/80">
                Press <span className="font-semibold text-white">ESC</span> to exit
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default PdfPreview;
