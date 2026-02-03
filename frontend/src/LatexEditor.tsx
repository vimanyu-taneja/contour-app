/**
 * LatexEditor.tsx
 * 
 * Monaco-based LaTeX editor.
 * Optimized for long writing sessions.
 */

import { Editor, OnMount } from '@monaco-editor/react';
import { useEffect, useState, useRef, useImperativeHandle, forwardRef, useCallback } from 'react';
import type { editor, languages, IDisposable } from 'monaco-editor';
import { diffLines } from 'diff';
import { autocompleteService, AutocompleteService } from './services/autocompleteService';

interface LatexEditorProps {
  value: string;
  onChange: (value: string | undefined) => void;
  onInlineEdit?: () => void;
  onDiffAccept?: () => void;
  onDiffReject?: () => void;
}

export interface SelectionInfo {
  selectedText: string;
  startLine: number;
  endLine: number;
  startColumn: number;
  endColumn: number;
}

export interface InlineDiffInfo {
  originalText: string;
  suggestedText: string;
  range: SelectionInfo | null; // null means full document
}

export interface LatexEditorRef {
  getSelection: () => SelectionInfo | null;
  replaceSelection: (newText: string) => void;
  replaceRange: (newText: string, range: SelectionInfo) => void;
  getCursorPosition: () => { top: number; left: number } | null;
  focus: () => void;
  revealLine: (lineNumber: number) => void;
  showInlineDiff: (diff: InlineDiffInfo) => void;
  clearInlineDiff: () => void;
  acceptInlineDiff: () => void;
  rejectInlineDiff: () => void;
  // View zone for inline edit modal
  insertModalViewZone: (lineNumber: number, element: HTMLElement, heightInPx: number) => void;
  removeModalViewZone: () => void;
  // Undo/Redo
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  // Text insertion
  insertText: (text: string) => void;
}

const LatexEditor = forwardRef<LatexEditorRef, LatexEditorProps>(({ value, onChange, onInlineEdit, onDiffAccept, onDiffReject }, ref) => {
  // Initialize isDark by checking the document immediately
  const [isDark, setIsDark] = useState(() => {
    return document.documentElement.classList.contains('dark');
  });
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof import('monaco-editor') | null>(null);
  const onInlineEditRef = useRef(onInlineEdit);
  const onDiffAcceptRef = useRef(onDiffAccept);
  const onDiffRejectRef = useRef(onDiffReject);

  // Inline diff state
  const decorationsRef = useRef<string[]>([]);
  const viewZonesRef = useRef<string[]>([]);
  const pendingDiffRef = useRef<InlineDiffInfo | null>(null);
  const originalValueRef = useRef<string | null>(null);
  const diffButtonsZoneIdRef = useRef<string | null>(null);
  
  // Modal view zone state
  const modalViewZoneIdRef = useRef<string | null>(null);
  
  // Autocomplete provider disposable
  const autocompleteProviderRef = useRef<IDisposable | null>(null);

  // Keep the refs updated with latest callbacks
  useEffect(() => {
    onInlineEditRef.current = onInlineEdit;
  }, [onInlineEdit]);

  useEffect(() => {
    onDiffAcceptRef.current = onDiffAccept;
  }, [onDiffAccept]);

  useEffect(() => {
    onDiffRejectRef.current = onDiffReject;
  }, [onDiffReject]);

  useEffect(() => {
    // Check for dark mode
    const checkDarkMode = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    
    checkDarkMode();
    
    // Observe class changes on html element
    const observer = new MutationObserver(checkDarkMode);
    observer.observe(document.documentElement, { 
      attributes: true, 
      attributeFilter: ['class'] 
    });
    
    return () => observer.disconnect();
  }, []);

  // Update Monaco theme when dark mode changes
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (editor && monaco) {
      monaco.editor.setTheme(isDark ? 'latex-dark' : 'latex-light');
    }
  }, [isDark]);

  // Cleanup autocomplete provider on unmount
  useEffect(() => {
    return () => {
      autocompleteProviderRef.current?.dispose();
      autocompleteService.cancelPending();
    };
  }, []);

  const handleEditorMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Register enhanced LaTeX language configuration
    monaco.languages.register({ id: 'latex' });
    
    // Set language configuration
    monaco.languages.setLanguageConfiguration('latex', {
      comments: {
        lineComment: '%',
      },
      brackets: [
        ['{', '}'],
        ['[', ']'],
        ['(', ')'],
      ],
      autoClosingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '$', close: '$' },
        { open: '`', close: "'" },
      ],
      surroundingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '$', close: '$' },
      ],
    });

    // Register custom tokenization rules for LaTeX
    monaco.languages.setMonarchTokensProvider('latex', {
      defaultToken: '',
      tokenPostfix: '.latex',

      brackets: [
        { open: '{', close: '}', token: 'delimiter.curly' },
        { open: '[', close: ']', token: 'delimiter.square' },
        { open: '(', close: ')', token: 'delimiter.parenthesis' },
      ],

      keywords: [
        'documentclass', 'usepackage', 'begin', 'end',
        'title', 'author', 'date', 'maketitle',
        'section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph',
        'chapter', 'part',
        'textbf', 'textit', 'underline', 'emph', 'texttt', 'textrm', 'textsf',
        'cite', 'ref', 'label', 'pageref', 'autoref',
        'includegraphics', 'caption', 'centering',
        'footnote', 'item', 'newcommand', 'renewcommand',
        'newenvironment', 'usepackage', 'input', 'include',
      ],

      environments: [
        'document', 'abstract', 'equation', 'align', 'gather',
        'itemize', 'enumerate', 'description', 'verbatim',
        'table', 'figure', 'center', 'quote', 'quotation',
        'theorem', 'lemma', 'proof', 'definition',
        'tabular', 'array', 'matrix', 'cases',
      ],

      escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})/,

      tokenizer: {
        root: [
          // Comments
          [/%.*$/, 'comment'],

          // Math mode - inline
          [/\$\$/, { token: 'string.math', next: '@mathDisplay' }],
          [/\$/, { token: 'string.math', next: '@mathInline' }],
          
          // Math mode - display \[ \]
          [/\\\[/, { token: 'string.math', next: '@mathBracket' }],

          // Commands
          [/\\([a-zA-Z@]+)/, {
            cases: {
              '@keywords': 'keyword',
              '@default': 'keyword.command'
            }
          }],

          // Environment begin/end
          [/\\(begin|end)\{([a-zA-Z*]+)\}/, {
            cases: {
              '$2@environments': ['keyword', 'type.identifier'],
              '@default': ['keyword', 'identifier']
            }
          }],

          // Special characters
          [/[{}[\]()]/, '@brackets'],
          
          // Numbers
          [/\d+/, 'number'],

          // Strings
          [/"([^"\\]|\\.)*$/, 'string.invalid'],
          [/"/, { token: 'string.quote', next: '@string' }],
        ],

        mathInline: [
          [/[^$\\]+/, 'string.math'],
          [/\\[a-zA-Z@]+/, 'keyword.math'],
          [/\$/, { token: 'string.math', next: '@pop' }],
        ],

        mathDisplay: [
          [/[^$\\]+/, 'string.math'],
          [/\\[a-zA-Z@]+/, 'keyword.math'],
          [/\$\$/, { token: 'string.math', next: '@pop' }],
        ],

        mathBracket: [
          [/[^\]\\]+/, 'string.math'],
          [/\\[a-zA-Z@]+/, 'keyword.math'],
          [/\\\]/, { token: 'string.math', next: '@pop' }],
        ],

        string: [
          [/[^\\"]+/, 'string'],
          [/@escapes/, 'string.escape'],
          [/\\./, 'string.escape.invalid'],
          [/"/, { token: 'string.quote', next: '@pop' }],
        ],
      },
    });

    // Define custom color theme for LaTeX - Light Mode
    monaco.editor.defineTheme('latex-light', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6b6b6b', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'd73a49', fontStyle: 'bold' },
        { token: 'keyword.command', foreground: '0d99ff' }, // Accent blue
        { token: 'keyword.math', foreground: 'e36209' }, // Orange for math commands
        { token: 'type.identifier', foreground: '6f42c1' }, // Purple for environments
        { token: 'string.math', foreground: '0077aa', fontStyle: 'italic' }, // Math content
        { token: 'number', foreground: '005cc5' },
        { token: 'delimiter.curly', foreground: '24292e' },
        { token: 'delimiter.square', foreground: '24292e' },
        { token: 'delimiter.parenthesis', foreground: '24292e' },
      ],
      colors: {
        'editor.background': '#ffffff',
        'editor.foreground': '#1a1a1a',
        'editor.lineHighlightBackground': '#f8f8f8',
        'editorLineNumber.foreground': '#9a9a9a',
        'editorLineNumber.activeForeground': '#6b6b6b',
        'editor.selectionBackground': '#cce5ff',
        'editor.inactiveSelectionBackground': '#e5f0ff',
        'editor.selectionHighlightBackground': '#cce5ff66',
        'editor.findMatchBackground': '#ffe066',
        'editor.findMatchHighlightBackground': '#ffe06666',
      },
    });

    // Define custom color theme for LaTeX - Dark Mode (Dracula inspired)
    monaco.editor.defineTheme('latex-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6272a4', fontStyle: 'italic' }, // Dracula comment
        { token: 'keyword', foreground: 'ff79c6', fontStyle: 'bold' }, // Dracula pink for keywords
        { token: 'keyword.command', foreground: '8be9fd' }, // Dracula cyan for commands
        { token: 'keyword.math', foreground: 'ffb86c' }, // Dracula orange for math commands
        { token: 'type.identifier', foreground: 'bd93f9' }, // Dracula purple for environments
        { token: 'string.math', foreground: 'f1fa8c', fontStyle: 'italic' }, // Dracula yellow for math
        { token: 'number', foreground: 'bd93f9' }, // Dracula purple
        { token: 'delimiter.curly', foreground: 'f8f8f2' }, // Dracula foreground
        { token: 'delimiter.square', foreground: 'f8f8f2' },
        { token: 'delimiter.parenthesis', foreground: 'f8f8f2' },
      ],
      colors: {
        'editor.background': '#282a36', // Dracula background
        'editor.foreground': '#f8f8f2', // Dracula foreground
        'editor.lineHighlightBackground': '#2d2f3a', // Subtle darker grey for current line
        'editorLineNumber.foreground': '#6272a4', // Dracula comment color
        'editorLineNumber.activeForeground': '#f8f8f2',
        'editor.selectionBackground': '#44475a', // Dracula selection
        'editor.inactiveSelectionBackground': '#3d4051',
        'editor.selectionHighlightBackground': '#44475a66',
        'editor.findMatchBackground': '#ffb86c66', // Dracula orange, muted
        'editor.findMatchHighlightBackground': '#ffb86c44',
      },
    });

    // Set the initial theme based on current dark mode state
    monaco.editor.setTheme(isDark ? 'latex-dark' : 'latex-light');

    // Register CMD/CTRL+B for bold
    editor.addAction({
      id: 'contour.bold',
      label: 'Bold',
      keybindings: [
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB,
      ],
      run: () => {
        const selection = editor.getSelection();
        if (!selection) return;

        const model = editor.getModel();
        if (!model) return;

        const selectedText = model.getValueInRange(selection);
        if (!selectedText) {
          editor.executeEdits('bold', [{
            range: selection,
            text: '\\textbf{}',
          }]);
        } else {
          editor.executeEdits('bold', [{
            range: selection,
            text: `\\textbf{${selectedText}}`,
          }]);
        }
      },
    });

    // Register CMD/CTRL+I for italic
    editor.addAction({
      id: 'contour.italic',
      label: 'Italic',
      keybindings: [
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI,
      ],
      run: () => {
        const selection = editor.getSelection();
        if (!selection) return;

        const model = editor.getModel();
        if (!model) return;

        const selectedText = model.getValueInRange(selection);
        if (!selectedText) {
          editor.executeEdits('italic', [{
            range: selection,
            text: '\\textit{}',
          }]);
        } else {
          editor.executeEdits('italic', [{
            range: selection,
            text: `\\textit{${selectedText}}`,
          }]);
        }
      },
    });

    // Register CMD/CTRL+Enter to accept inline diff
    editor.addAction({
      id: 'contour.acceptDiff',
      label: 'Accept Changes',
      keybindings: [
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
      ],
      run: () => {
        if (pendingDiffRef.current && onDiffAcceptRef.current) {
          onDiffAcceptRef.current();
        }
      },
    });

    // Register CMD/CTRL+Backspace to reject inline diff
    editor.addAction({
      id: 'contour.rejectDiff',
      label: 'Reject Changes',
      keybindings: [
        monaco.KeyMod.CtrlCmd | monaco.KeyCode.Backspace,
      ],
      run: () => {
        if (pendingDiffRef.current && onDiffRejectRef.current) {
          onDiffRejectRef.current();
        }
      },
    });

    // Register inline completion provider for autocomplete
    const inlineCompletionProvider: languages.InlineCompletionsProvider = {
      provideInlineCompletions: async (model, position, context, token) => {
        // Don't provide completions if explicitly triggered (let user type naturally)
        // or if there's already a suggestion being shown
        if (context.triggerKind === monaco.languages.InlineCompletionTriggerKind.Explicit) {
          // For explicit triggers, we still want to provide completions
        }

        // Get text before and after cursor
        const textBeforeCursor = model.getValueInRange({
          startLineNumber: 1,
          startColumn: 1,
          endLineNumber: position.lineNumber,
          endColumn: position.column,
        });

        const textAfterCursor = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: position.column,
          endLineNumber: model.getLineCount(),
          endColumn: model.getLineMaxColumn(model.getLineCount()),
        });

        // Skip if prefix is too short
        if (textBeforeCursor.trim().length < 3) {
          return { items: [] };
        }

        // Check if cancelled
        if (token.isCancellationRequested) {
          return { items: [] };
        }

        try {
          const result = await autocompleteService.getCompletion({
            prefix: textBeforeCursor,
            suffix: textAfterCursor,
            lineNumber: position.lineNumber,
            column: position.column,
          });

          // Check if cancelled during async operation
          if (token.isCancellationRequested || !result) {
            return { items: [] };
          }

          // Clean up the completion
          const cleanedCompletion = AutocompleteService.cleanCompletion(
            result.completion,
            {
              prefix: textBeforeCursor,
              suffix: textAfterCursor,
              lineNumber: position.lineNumber,
              column: position.column,
            }
          );

          if (!cleanedCompletion) {
            return { items: [] };
          }

          return {
            items: [
              {
                insertText: cleanedCompletion,
                range: new monaco.Range(
                  position.lineNumber,
                  position.column,
                  position.lineNumber,
                  position.column
                ),
              },
            ],
          };
        } catch (error) {
          console.error('Inline completion error:', error);
          return { items: [] };
        }
      },
      freeInlineCompletions: () => {
        // Cleanup if needed
      },
    };

    // Register the provider for latex language
    autocompleteProviderRef.current = monaco.languages.registerInlineCompletionsProvider(
      'latex',
      inlineCompletionProvider
    );

    // Also register for plain text in case latex language isn't recognized
    monaco.languages.registerInlineCompletionsProvider(
      'plaintext',
      inlineCompletionProvider
    );
  }, [isDark]);

  // Clear all diff decorations and view zones
  const clearDiffDecorations = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;

    // Clear decorations
    if (decorationsRef.current.length > 0) {
      editor.deltaDecorations(decorationsRef.current, []);
      decorationsRef.current = [];
    }

    // Clear button view zone
    if (diffButtonsZoneIdRef.current) {
      editor.changeViewZones((accessor) => {
        accessor.removeZone(diffButtonsZoneIdRef.current!);
      });
      diffButtonsZoneIdRef.current = null;
    }

    // Clear view zones
    if (viewZonesRef.current.length > 0) {
      editor.changeViewZones((accessor) => {
        viewZonesRef.current.forEach((id) => accessor.removeZone(id));
      });
      viewZonesRef.current = [];
    }

    pendingDiffRef.current = null;
  }, []);

  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    getSelection: (): SelectionInfo | null => {
      const editor = editorRef.current;
      if (!editor) return null;

      const selection = editor.getSelection();
      if (!selection) return null;

      const model = editor.getModel();
      if (!model) return null;

      const selectedText = model.getValueInRange(selection);
      
      return {
        selectedText,
        startLine: selection.startLineNumber,
        endLine: selection.endLineNumber,
        startColumn: selection.startColumn,
        endColumn: selection.endColumn,
      };
    },

    replaceSelection: (newText: string) => {
      const editor = editorRef.current;
      if (!editor) return;

      const selection = editor.getSelection();
      if (!selection) return;

      // If no selection, replace entire document
      if (selection.isEmpty()) {
        const model = editor.getModel();
        if (model) {
          const fullRange = model.getFullModelRange();
          editor.executeEdits('inline-edit', [{
            range: fullRange,
            text: newText,
          }]);
        }
      } else {
        editor.executeEdits('inline-edit', [{
          range: selection,
          text: newText,
        }]);
      }
    },

    replaceRange: (newText: string, range: SelectionInfo) => {
      const editor = editorRef.current;
      if (!editor) return;

      const model = editor.getModel();
      if (!model) return;

      // Create a Monaco Range from the SelectionInfo
      const monacoRange = {
        startLineNumber: range.startLine,
        startColumn: range.startColumn,
        endLineNumber: range.endLine,
        endColumn: range.endColumn,
      };

      editor.executeEdits('inline-edit', [{
        range: monacoRange,
        text: newText,
      }]);
    },

    getCursorPosition: (): { top: number; left: number } | null => {
      const editor = editorRef.current;
      if (!editor) return null;

      const position = editor.getPosition();
      if (!position) return null;

      // Get the DOM node for the cursor position
      const editorDom = editor.getDomNode();
      if (!editorDom) return null;

      const scrollTop = editor.getScrollTop();
      const scrollLeft = editor.getScrollLeft();
      const lineHeight = editor.getOption(66); // EditorOption.lineHeight

      // Calculate position based on line number and column
      const topPos = editor.getTopForLineNumber(position.lineNumber) - scrollTop;
      const leftPos = editor.getOffsetForColumn(position.lineNumber, position.column) - scrollLeft;

      // Get editor container's position
      const rect = editorDom.getBoundingClientRect();

      return {
        top: rect.top + topPos + lineHeight + 8, // Add some padding
        left: rect.left + leftPos,
      };
    },

    focus: () => {
      editorRef.current?.focus();
    },

    revealLine: (lineNumber: number) => {
      const editor = editorRef.current;
      if (!editor) return;
      
      editor.revealLineInCenter(lineNumber);
      editor.setPosition({ lineNumber, column: 1 });
    },

    showInlineDiff: (diff: InlineDiffInfo) => {
      const editor = editorRef.current;
      const monaco = monacoRef.current;
      if (!editor || !monaco) return;

      // Clear any existing diff
      clearDiffDecorations();

      // Store the diff info and original value for accept/reject
      pendingDiffRef.current = diff;
      originalValueRef.current = editor.getValue();

      const model = editor.getModel();
      if (!model) return;

      // Compute line-by-line diff
      const changes = diffLines(diff.originalText, diff.suggestedText);

      const newDecorations: editor.IModelDeltaDecoration[] = [];
      const viewZonesToAdd: { afterLineNumber: number; content: string; isAddition: boolean }[] = [];

      // Determine the starting line for the diff
      const startLine = diff.range?.startLine ?? 1;
      let currentLine = startLine;

      changes.forEach((change) => {
        const lines = change.value.split('\n');
        // Remove trailing empty string from split
        if (lines[lines.length - 1] === '') {
          lines.pop();
        }

        if (change.removed) {
          // Mark removed lines with red background and strikethrough
          lines.forEach((line, idx) => {
            newDecorations.push({
              range: new monaco.Range(currentLine + idx, 1, currentLine + idx, 1000),
              options: {
                isWholeLine: true,
                className: 'diff-removed-line',
                glyphMarginClassName: 'diff-removed-glyph',
                overviewRuler: {
                  color: 'rgba(220, 38, 38, 0.8)',
                  position: monaco.editor.OverviewRulerLane.Left,
                },
              },
            });
          });
          currentLine += lines.length;
        } else if (change.added) {
          // Add view zones for new lines (show as inserted content)
          const insertAfterLine = currentLine - 1;
          viewZonesToAdd.push({
            afterLineNumber: insertAfterLine,
            content: lines.join('\n'),
            isAddition: true,
          });
        } else {
          // Unchanged lines - just advance
          currentLine += lines.length;
        }
      });

      // Apply decorations
      decorationsRef.current = editor.deltaDecorations([], newDecorations);

      // Add view zones for added lines and the accept/reject buttons
      editor.changeViewZones((accessor) => {
        let lastDiffLine = startLine;

        viewZonesToAdd.forEach(({ afterLineNumber, content, isAddition }) => {
          const lines = content.split('\n');

          const domNode = document.createElement('div');
          domNode.className = 'diff-added-zone';
          domNode.style.background = 'rgba(22, 163, 74, 0.15)';
          domNode.style.borderLeft = '3px solid rgba(22, 163, 74, 0.8)';
          domNode.style.paddingLeft = '8px';
          domNode.style.fontFamily = 'var(--font-mono)';
          domNode.style.fontSize = '14px';
          domNode.style.lineHeight = '22px';
          domNode.style.whiteSpace = 'pre';
          domNode.style.color = 'var(--c-success)';

          lines.forEach((line) => {
            const lineDiv = document.createElement('div');
            lineDiv.textContent = '+ ' + line;
            domNode.appendChild(lineDiv);
          });

          const zoneId = accessor.addZone({
            afterLineNumber,
            heightInLines: lines.length,
            domNode,
          });
          viewZonesRef.current.push(zoneId);

          // Track the last line of the diff
          lastDiffLine = Math.max(lastDiffLine, afterLineNumber + lines.length);
        });

        // Add Cursor-style accept/reject buttons at the end of the diff
        const buttonsDomNode = document.createElement('div');
        buttonsDomNode.style.display = 'flex';
        buttonsDomNode.style.alignItems = 'center';
        buttonsDomNode.style.gap = '6px';
        buttonsDomNode.style.padding = '6px 8px';
        buttonsDomNode.style.marginTop = '4px';
        buttonsDomNode.style.marginBottom = '4px';
        buttonsDomNode.style.background = 'var(--c-surface)';
        buttonsDomNode.style.borderRadius = '6px';
        buttonsDomNode.style.border = '1px solid var(--c-border)';
        buttonsDomNode.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
        buttonsDomNode.style.width = 'fit-content';

        // Detect if Mac for keyboard shortcut display
        const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
        const modKey = isMac ? '⌘' : 'Ctrl+';

        // Reject button (styled like Cursor's "Undo")
        const rejectBtn = document.createElement('button');
        rejectBtn.innerHTML = `<span style="opacity: 0.7">Reject</span><span style="margin-left: 6px; opacity: 0.5; font-size: 11px">${modKey}⌫</span>`;
        rejectBtn.style.display = 'flex';
        rejectBtn.style.alignItems = 'center';
        rejectBtn.style.padding = '5px 10px';
        rejectBtn.style.fontSize = '12px';
        rejectBtn.style.fontWeight = '500';
        rejectBtn.style.fontFamily = 'var(--font-family-ui)';
        rejectBtn.style.color = 'var(--c-text-muted)';
        rejectBtn.style.background = 'transparent';
        rejectBtn.style.border = 'none';
        rejectBtn.style.borderRadius = '4px';
        rejectBtn.style.cursor = 'pointer';
        rejectBtn.style.transition = 'background 0.15s';
        rejectBtn.onmouseenter = () => { rejectBtn.style.background = 'var(--c-surface-muted)'; };
        rejectBtn.onmouseleave = () => { rejectBtn.style.background = 'transparent'; };
        rejectBtn.onclick = () => {
          if (onDiffRejectRef.current) {
            onDiffRejectRef.current();
          }
        };

        // Accept button (styled like Cursor's "Keep" - green background)
        const acceptBtn = document.createElement('button');
        acceptBtn.innerHTML = `<span>Accept</span><span style="margin-left: 6px; opacity: 0.7; font-size: 11px">${modKey}↵</span>`;
        acceptBtn.style.display = 'flex';
        acceptBtn.style.alignItems = 'center';
        acceptBtn.style.padding = '5px 10px';
        acceptBtn.style.fontSize = '12px';
        acceptBtn.style.fontWeight = '500';
        acceptBtn.style.fontFamily = 'var(--font-family-ui)';
        acceptBtn.style.color = 'white';
        acceptBtn.style.background = 'rgb(22, 163, 74)';
        acceptBtn.style.border = 'none';
        acceptBtn.style.borderRadius = '4px';
        acceptBtn.style.cursor = 'pointer';
        acceptBtn.style.transition = 'background 0.15s';
        acceptBtn.onmouseenter = () => { acceptBtn.style.background = 'rgb(20, 145, 66)'; };
        acceptBtn.onmouseleave = () => { acceptBtn.style.background = 'rgb(22, 163, 74)'; };
        acceptBtn.onclick = () => {
          if (onDiffAcceptRef.current) {
            onDiffAcceptRef.current();
          }
        };

        buttonsDomNode.appendChild(rejectBtn);
        buttonsDomNode.appendChild(acceptBtn);

        const buttonsZoneId = accessor.addZone({
          afterLineNumber: currentLine > 1 ? currentLine - 1 : model.getLineCount(),
          heightInPx: 40,
          domNode: buttonsDomNode,
        });
        diffButtonsZoneIdRef.current = buttonsZoneId;
      });

      // Scroll to the diff area
      editor.revealLineInCenter(startLine);
    },

    clearInlineDiff: () => {
      clearDiffDecorations();
      originalValueRef.current = null;
    },

    acceptInlineDiff: () => {
      const editor = editorRef.current;
      const diff = pendingDiffRef.current;
      if (!editor || !diff) return;

      // Clear the visual diff
      clearDiffDecorations();

      // Apply the suggested text
      const model = editor.getModel();
      if (!model) return;

      if (diff.range) {
        // Replace the specific range
        const range = new monacoRef.current!.Range(
          diff.range.startLine,
          diff.range.startColumn,
          diff.range.endLine,
          diff.range.endColumn
        );
        editor.executeEdits('inline-edit-accept', [{
          range,
          text: diff.suggestedText,
        }]);
      } else {
        // Replace entire document
        const fullRange = model.getFullModelRange();
        editor.executeEdits('inline-edit-accept', [{
          range: fullRange,
          text: diff.suggestedText,
        }]);
      }

      originalValueRef.current = null;
    },

    rejectInlineDiff: () => {
      const editor = editorRef.current;
      if (!editor) return;

      // Clear the visual diff
      clearDiffDecorations();

      // Restore original value if we have it
      if (originalValueRef.current !== null) {
        const model = editor.getModel();
        if (model) {
          const fullRange = model.getFullModelRange();
          editor.executeEdits('inline-edit-reject', [{
            range: fullRange,
            text: originalValueRef.current,
          }]);
        }
        originalValueRef.current = null;
      }
    },

    insertModalViewZone: (lineNumber: number, element: HTMLElement, heightInPx: number) => {
      const editor = editorRef.current;
      if (!editor) return;

      // Remove existing modal view zone if any
      if (modalViewZoneIdRef.current) {
        editor.changeViewZones((accessor) => {
          if (modalViewZoneIdRef.current) {
            accessor.removeZone(modalViewZoneIdRef.current);
          }
        });
        modalViewZoneIdRef.current = null;
      }

      // Calculate height in lines based on line height (22px)
      const lineHeight = 22;
      const heightInLines = Math.ceil(heightInPx / lineHeight);

      editor.changeViewZones((accessor) => {
        const zoneId = accessor.addZone({
          afterLineNumber: Math.max(0, lineNumber - 1),
          heightInPx,
          domNode: element,
          suppressMouseDown: false,
        });
        modalViewZoneIdRef.current = zoneId;
      });

      // Scroll to show the modal
      editor.revealLineInCenter(lineNumber);
    },

    removeModalViewZone: () => {
      const editor = editorRef.current;
      if (!editor || !modalViewZoneIdRef.current) return;

      editor.changeViewZones((accessor) => {
        if (modalViewZoneIdRef.current) {
          accessor.removeZone(modalViewZoneIdRef.current);
          modalViewZoneIdRef.current = null;
        }
      });
    },

    undo: () => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.trigger('keyboard', 'undo', null);
    },

    redo: () => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.trigger('keyboard', 'redo', null);
    },

    canUndo: () => {
      const editor = editorRef.current;
      if (!editor) return false;
      const model = editor.getModel();
      if (!model) return false;
      return model.canUndo();
    },

    canRedo: () => {
      const editor = editorRef.current;
      if (!editor) return false;
      const model = editor.getModel();
      if (!model) return false;
      return model.canRedo();
    },

    insertText: (text: string) => {
      const editor = editorRef.current;
      if (!editor) return;

      const selection = editor.getSelection();
      if (!selection) return;

      editor.executeEdits('insert-text', [{
        range: selection,
        text,
      }]);

      // Move cursor to end of inserted text
      const position = editor.getPosition();
      if (position) {
        editor.setPosition(position);
      }
    },
  }), [clearDiffDecorations]);

  return (
    <div className="w-full h-full">
      <Editor
        height="100%"
        language="latex"
        value={value}
        onChange={onChange}
        onMount={handleEditorMount}
        theme={isDark ? 'latex-dark' : 'latex-light'}
        options={{
          fontFamily: 'var(--font-mono)',
          fontSize: 14,
          lineHeight: 22,
          padding: { top: 16, bottom: 16 },
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          wordWrap: 'on',
          lineNumbers: 'on',
          lineNumbersMinChars: 3, // Reduce line number column width
          renderLineHighlight: 'line',
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          smoothScrolling: true,
          folding: true,
          automaticLayout: true,
          tabSize: 2,
          overviewRulerBorder: false,
          hideCursorInOverviewRuler: true,
          glyphMargin: false, // Disable glyph margin to reduce left padding
          scrollbar: {
            vertical: 'auto',
            horizontal: 'auto',
            verticalScrollbarSize: 8,
            horizontalScrollbarSize: 8,
          },
          // Inline suggestions (autocomplete) settings
          inlineSuggest: {
            enabled: true,
            mode: 'subwordSmart', // Show suggestions inline, accept with Tab
            showToolbar: 'never', // Keep it non-intrusive
          },
          // Quick suggestions settings
          quickSuggestions: false, // Disable popup suggestions, use inline only
          suggestOnTriggerCharacters: false, // Don't show popup on trigger chars
          acceptSuggestionOnEnter: 'off', // Only accept with Tab, not Enter
          tabCompletion: 'on', // Enable Tab to accept inline suggestions
        }}
      />
    </div>
  );
});

LatexEditor.displayName = 'LatexEditor';

export default LatexEditor;
