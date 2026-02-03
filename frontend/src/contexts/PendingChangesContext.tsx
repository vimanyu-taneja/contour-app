/**
 * PendingChangesContext.tsx
 *
 * Context for sharing pending AI-suggested changes between
 * the chat panel and the editor.
 */

import { createContext, useContext, useState, useCallback, useMemo, useRef, ReactNode } from 'react';
import { Change } from 'diff';

export interface PendingChange {
  id: string;
  messageId: string;
  fileName: string;
  filePath?: string;
  originalContent: string;
  suggestedContent: string;
  changes: Change[];
  addedLines: number;
  removedLines: number;
  createdAt: number;
}

type ChangeCallback = (change: PendingChange) => void;

interface PendingChangesContextValue {
  changes: PendingChange[];
  totalFiles: number;
  totalAdded: number;
  totalRemoved: number;
  isExpanded: boolean;
  hasChanges: boolean;
  setExpanded: (expanded: boolean) => void;
  toggleExpanded: () => void;
  addChange: (change: Omit<PendingChange, 'addedLines' | 'removedLines'>) => void;
  removeChange: (id: string) => void;
  acceptChange: (id: string) => PendingChange | null;
  rejectChange: (id: string) => PendingChange | null;
  acceptAll: () => PendingChange[];
  rejectAll: () => PendingChange[];
  clear: () => void;
  // Subscribe to accept/reject events (supports multiple listeners)
  subscribeToAccept: (callback: ChangeCallback) => () => void;
  subscribeToReject: (callback: ChangeCallback) => () => void;
}

const PendingChangesContext = createContext<PendingChangesContextValue | null>(null);

export function PendingChangesProvider({ children }: { children: ReactNode }) {
  const [changesMap, setChangesMap] = useState<Map<string, PendingChange>>(new Map());
  const [isExpanded, setIsExpanded] = useState(false);
  // Use refs for callback arrays to support multiple listeners without re-renders
  const onAcceptCallbacksRef = useRef<Set<ChangeCallback>>(new Set());
  const onRejectCallbacksRef = useRef<Set<ChangeCallback>>(new Set());

  const changes = useMemo(() => Array.from(changesMap.values()), [changesMap]);
  const hasChanges = changesMap.size > 0;
  const totalFiles = changesMap.size;
  const totalAdded = useMemo(() => changes.reduce((sum, c) => sum + c.addedLines, 0), [changes]);
  const totalRemoved = useMemo(() => changes.reduce((sum, c) => sum + c.removedLines, 0), [changes]);

  const setExpanded = useCallback((expanded: boolean) => {
    setIsExpanded(expanded);
  }, []);

  const toggleExpanded = useCallback(() => {
    setIsExpanded(prev => !prev);
  }, []);

  const addChange = useCallback((change: Omit<PendingChange, 'addedLines' | 'removedLines'>) => {
    const addedLines = change.changes
      .filter(c => c.added)
      .reduce((sum, c) => sum + (c.value.match(/\n/g)?.length || 1), 0);
    const removedLines = change.changes
      .filter(c => c.removed)
      .reduce((sum, c) => sum + (c.value.match(/\n/g)?.length || 1), 0);

    const fullChange: PendingChange = {
      ...change,
      addedLines,
      removedLines,
    };

    setChangesMap(prev => {
      const newMap = new Map(prev);
      newMap.set(change.id, fullChange);
      return newMap;
    });
    // Keep collapsed by default - user can expand manually
  }, []);

  const removeChange = useCallback((id: string) => {
    setChangesMap(prev => {
      const newMap = new Map(prev);
      newMap.delete(id);
      return newMap;
    });
  }, []);

  const acceptChange = useCallback((id: string): PendingChange | null => {
    const change = changesMap.get(id);
    if (change) {
      removeChange(id);
      onAcceptCallbacksRef.current.forEach(cb => cb(change));
      return change;
    }
    return null;
  }, [changesMap, removeChange]);

  const rejectChange = useCallback((id: string): PendingChange | null => {
    const change = changesMap.get(id);
    if (change) {
      removeChange(id);
      onRejectCallbacksRef.current.forEach(cb => cb(change));
      return change;
    }
    return null;
  }, [changesMap, removeChange]);

  const acceptAll = useCallback((): PendingChange[] => {
    const allChanges = Array.from(changesMap.values());
    setChangesMap(new Map());
    setIsExpanded(false);
    allChanges.forEach(change => {
      onAcceptCallbacksRef.current.forEach(cb => cb(change));
    });
    return allChanges;
  }, [changesMap]);

  const rejectAll = useCallback((): PendingChange[] => {
    const allChanges = Array.from(changesMap.values());
    setChangesMap(new Map());
    setIsExpanded(false);
    allChanges.forEach(change => {
      onRejectCallbacksRef.current.forEach(cb => cb(change));
    });
    return allChanges;
  }, [changesMap]);

  const clear = useCallback(() => {
    setChangesMap(new Map());
    setIsExpanded(false);
  }, []);

  const subscribeToAccept = useCallback((callback: ChangeCallback): (() => void) => {
    onAcceptCallbacksRef.current.add(callback);
    return () => {
      onAcceptCallbacksRef.current.delete(callback);
    };
  }, []);

  const subscribeToReject = useCallback((callback: ChangeCallback): (() => void) => {
    onRejectCallbacksRef.current.add(callback);
    return () => {
      onRejectCallbacksRef.current.delete(callback);
    };
  }, []);

  const value = useMemo(() => ({
    changes,
    totalFiles,
    totalAdded,
    totalRemoved,
    isExpanded,
    hasChanges,
    setExpanded,
    toggleExpanded,
    addChange,
    removeChange,
    acceptChange,
    rejectChange,
    acceptAll,
    rejectAll,
    clear,
    subscribeToAccept,
    subscribeToReject,
  }), [
    changes,
    totalFiles,
    totalAdded,
    totalRemoved,
    isExpanded,
    hasChanges,
    setExpanded,
    toggleExpanded,
    addChange,
    removeChange,
    acceptChange,
    rejectChange,
    acceptAll,
    rejectAll,
    clear,
    subscribeToAccept,
    subscribeToReject,
  ]);

  return (
    <PendingChangesContext.Provider value={value}>
      {children}
    </PendingChangesContext.Provider>
  );
}

export function usePendingChangesContext() {
  const context = useContext(PendingChangesContext);
  if (!context) {
    throw new Error('usePendingChangesContext must be used within PendingChangesProvider');
  }
  return context;
}
