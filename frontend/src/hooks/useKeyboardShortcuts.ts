/**
 * useKeyboardShortcuts.ts
 * 
 * Centralized keyboard shortcut handling for Contour.
 * Define all shortcuts in SHORTCUTS and pass handlers via the hook.
 */

import { useEffect, useCallback } from 'react';

export type ShortcutId = 'compile' | 'toggleChat' | 'toggleFiles' | 'newDocument' | 'find';

interface ShortcutDefinition {
  key: string;
  ctrl?: boolean;  // Ctrl on Windows/Linux, Cmd on Mac
  shift?: boolean;
  alt?: boolean;
  description: string;
}

/**
 * Central registry of all keyboard shortcuts.
 * Add new shortcuts here.
 */
export const SHORTCUTS: Record<ShortcutId, ShortcutDefinition> = {
  compile: {
    key: 's',
    ctrl: true,
    description: 'Compile LaTeX document',
  },
  toggleFiles: {
    key: 'b',
    ctrl: true,
    description: 'Toggle files panel',
  },
  toggleChat: {
    key: 'l',
    ctrl: true,
    description: 'Toggle AI chat panel',
  },
  newDocument: {
    key: 'n',
    ctrl: true,
    shift: true,
    description: 'Create new document',
  },
  find: {
    key: 'f',
    ctrl: true,
    description: 'Find in editor',
  },
};

type ShortcutHandlers = Partial<Record<ShortcutId, () => void>>;

/**
 * Hook to register keyboard shortcut handlers.
 * Only shortcuts with provided handlers will be active.
 * 
 * @param handlers - Object mapping shortcut IDs to handler functions
 * 
 * @example
 * useKeyboardShortcuts({
 *   compile: () => triggerCompile(),
 *   toggleChat: () => setChatOpen(prev => !prev),
 * });
 */
export function useKeyboardShortcuts(handlers: ShortcutHandlers) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Check each shortcut that has a handler
    for (const [id, handler] of Object.entries(handlers)) {
      if (!handler) continue;
      
      const shortcut = SHORTCUTS[id as ShortcutId];
      if (!shortcut) continue;

      const ctrlOrCmd = e.ctrlKey || e.metaKey;
      const ctrlMatch = shortcut.ctrl ? ctrlOrCmd : !ctrlOrCmd;
      const shiftMatch = shortcut.shift ? e.shiftKey : !e.shiftKey;
      const altMatch = shortcut.alt ? e.altKey : !e.altKey;
      const keyMatch = e.key.toLowerCase() === shortcut.key.toLowerCase();

      if (ctrlMatch && shiftMatch && altMatch && keyMatch) {
        e.preventDefault();
        handler();
        return; // Only trigger one shortcut per keypress
      }
    }
  }, [handlers]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}

/**
 * Get a human-readable label for a shortcut (e.g., "⌘S" or "Ctrl+S")
 */
export function getShortcutLabel(id: ShortcutId): string {
  const shortcut = SHORTCUTS[id];
  if (!shortcut) return '';

  const isMac = typeof navigator !== 'undefined' && navigator.platform.includes('Mac');
  const parts: string[] = [];

  if (shortcut.ctrl) parts.push(isMac ? '⌘' : 'Ctrl');
  if (shortcut.shift) parts.push(isMac ? '⇧' : 'Shift');
  if (shortcut.alt) parts.push(isMac ? '⌥' : 'Alt');
  parts.push(shortcut.key.toUpperCase());

  return isMac ? parts.join('') : parts.join('+');
}
