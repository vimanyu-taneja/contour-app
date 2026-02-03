/**
 * useLatexCompiler.ts
 * 
 * Custom hook managing LaTeX compilation state and logic.
 * Handles debounced auto-compilation, manual compilation triggers,
 * and PDF URL lifecycle management.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { compileLatex, AdditionalFile } from '../api/compileService';

/** Debounce delay before auto-compiling (in milliseconds) */
const DEBOUNCE_MS = 800;

/**
 * State returned by the useLatexCompiler hook
 */
export interface CompilerState {
  /** URL to the compiled PDF (null if not yet compiled) */
  pdfUrl: string | null;
  /** Whether a compilation is currently in progress */
  isCompiling: boolean;
  /** Error message from the last failed compilation */
  compileError: string | null;
}

/**
 * Actions returned by the useLatexCompiler hook
 */
export interface CompilerActions {
  /** Manually trigger a compilation */
  triggerCompile: () => void;
  /** Clear the current compilation error */
  clearError: () => void;
}

/**
 * Hook for managing LaTeX compilation with auto-compile support.
 * 
 * @param latexContent - The current LaTeX source code
 * @param isTexFile - Whether the current file is a .tex file
 * @param additionalFiles - Optional array of additional files (e.g., .bib files)
 * @returns Compiler state and actions
 */
export function useLatexCompiler(
  latexContent: string, 
  isTexFile: boolean = true, 
  additionalFiles?: AdditionalFile[]
): CompilerState & CompilerActions {
  // Compilation state
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [compileError, setCompileError] = useState<string | null>(null);

  // Refs for cleanup and cancellation
  const pdfUrlRef = useRef<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isInitialMount = useRef(true);

  /**
   * Core compilation function.
   * Calls the API and manages the PDF URL lifecycle.
   */
  const performCompile = useCallback(async (content: string, signal?: AbortSignal) => {
    setIsCompiling(true);
    setCompileError(null);

    try {
      const result = await compileLatex(content, additionalFiles, signal);

      if (result.success) {
        // Revoke old ObjectURL to prevent memory leaks
        if (pdfUrlRef.current) {
          URL.revokeObjectURL(pdfUrlRef.current);
        }

        // Create new ObjectURL for the PDF
        const objectUrl = URL.createObjectURL(result.pdfBlob);
        pdfUrlRef.current = objectUrl;
        setPdfUrl(objectUrl);
      } else {
        setCompileError(result.error);
        console.error('Compilation error:', result.error);
      }
    } catch (error) {
      // Ignore abort errors (expected when cancelling)
      if (error instanceof Error && error.name === 'AbortError') {
        return;
      }
      throw error;
    } finally {
      setIsCompiling(false);
    }
  }, [additionalFiles]);

  /**
   * Manual compile trigger.
   * Cancels any pending auto-compile and starts immediately.
   */
  const triggerCompile = useCallback(() => {
    if (isCompiling) return;

    // Cancel pending auto-compile timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    // Abort any in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    performCompile(latexContent);
  }, [isCompiling, latexContent, performCompile]);

  /**
   * Clear the compilation error
   */
  const clearError = useCallback(() => {
    setCompileError(null);
  }, []);

  /**
   * Auto-compile effect: triggers compilation after debounce delay
   * when the LaTeX content changes.
   */
  useEffect(() => {
    // Skip auto-compile on initial mount
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    // Skip auto-compile if not a .tex file
    if (!isTexFile) {
      return;
    }

    // Cancel any pending compile
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Schedule new compilation after debounce delay
    debounceTimerRef.current = window.setTimeout(() => {
      abortControllerRef.current = new AbortController();
      performCompile(latexContent, abortControllerRef.current.signal);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [latexContent, performCompile, isTexFile]);

  /**
   * Cleanup effect: revokes ObjectURLs and cancels timers on unmount
   */
  useEffect(() => {
    return () => {
      if (pdfUrlRef.current) {
        URL.revokeObjectURL(pdfUrlRef.current);
      }
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  return {
    pdfUrl,
    isCompiling,
    compileError,
    triggerCompile,
    clearError,
  };
}

