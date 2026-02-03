/**
 * useResizablePanes.ts
 * 
 * Hook for managing resizable pane widths.
 * Persists pane sizes to localStorage.
 */

import { useState, useCallback, useEffect } from 'react';

interface UseResizablePanesOptions {
  initialWidths: number[]; // Array of initial widths in pixels
  minWidths?: number[]; // Array of minimum widths in pixels
  storageKey?: string; // localStorage key for persistence
}

export function useResizablePanes({
  initialWidths,
  minWidths = [],
  storageKey,
}: UseResizablePanesOptions) {
  // Load from localStorage if available
  const loadWidths = useCallback((): number[] => {
    if (storageKey && typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length === initialWidths.length) {
            return parsed;
          }
        }
      } catch (e) {
        console.warn('Failed to load pane widths from localStorage:', e);
      }
    }
    return initialWidths;
  }, [initialWidths, storageKey]);

  const [widths, setWidths] = useState<number[]>(loadWidths);

  // Save to localStorage when widths change
  useEffect(() => {
    if (storageKey && typeof window !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(widths));
      } catch (e) {
        console.warn('Failed to save pane widths to localStorage:', e);
      }
    }
  }, [widths, storageKey]);

  const handleResize = useCallback(
    (paneIndex: number, deltaX: number) => {
      setWidths((prevWidths) => {
        const newWidths = [...prevWidths];
        const leftPaneIndex = paneIndex;
        const rightPaneIndex = paneIndex + 1;

        if (rightPaneIndex >= newWidths.length) {
          return prevWidths; // Can't resize beyond last pane
        }

        const leftWidth = newWidths[leftPaneIndex];
        const rightWidth = newWidths[rightPaneIndex];

        const newLeftWidth = leftWidth + deltaX;
        const newRightWidth = rightWidth - deltaX;

        // Check minimum widths
        const leftMinWidth = minWidths[leftPaneIndex] ?? 200;
        const rightMinWidth = minWidths[rightPaneIndex] ?? 200;

        if (newLeftWidth < leftMinWidth || newRightWidth < rightMinWidth) {
          return prevWidths; // Don't resize if it would violate minimums
        }

        newWidths[leftPaneIndex] = newLeftWidth;
        newWidths[rightPaneIndex] = newRightWidth;

        return newWidths;
      });
    },
    [minWidths]
  );

  const resetWidths = useCallback((newWidths: number[]) => {
    setWidths(newWidths);
  }, []);

  return {
    widths,
    handleResize,
    resetWidths,
  };
}
