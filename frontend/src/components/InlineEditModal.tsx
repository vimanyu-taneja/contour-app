/**
 * InlineEditModal.tsx
 * 
 * CMD/CTRL+K inline edit modal for quick code edits.
 * Renders into a Monaco view zone to push code down instead of overlaying.
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import Button from './ui/Button';

type EditMode = 'edit' | 'question';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface InlineEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCode: string;
  fullDocument: string;
  selectionRange: { startLine: number; endLine: number; startColumn: number; endColumn: number } | null;
  onShowDiff: (originalText: string, suggestedText: string) => void;
  onAccept: () => void;
  onReject: () => void;
  onClearDiff: () => void;
  // View zone integration
  onInsertViewZone: (lineNumber: number, element: HTMLElement, height: number) => void;
  onRemoveViewZone: () => void;
}

const API_BASE_URL = 'http://localhost:3001';

// Height of the modal in pixels
const MODAL_HEIGHT = 110;

export default function InlineEditModal({
  isOpen,
  onClose,
  selectedCode,
  fullDocument,
  selectionRange,
  onShowDiff,
  onAccept,
  onReject,
  onClearDiff,
  onInsertViewZone,
  onRemoveViewZone,
}: InlineEditModalProps) {
  const [inputValue, setInputValue] = useState('');
  const [editMode, setEditMode] = useState<EditMode>('edit');
  const [isStreaming, setIsStreaming] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasPendingSuggestion, setHasPendingSuggestion] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const followUpInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);

  // Create and insert the view zone when modal opens
  useEffect(() => {
    if (isOpen) {
      // Create container element for the modal
      const container = document.createElement('div');
      container.style.width = '100%';
      container.style.height = `${MODAL_HEIGHT}px`;
      container.style.minHeight = `${MODAL_HEIGHT}px`;
      container.style.boxSizing = 'border-box';
      container.style.overflow = 'visible';
      container.style.position = 'relative';
      container.style.display = 'block';
      container.style.visibility = 'visible';
      container.style.opacity = '1';
      // Use CSS variables for theming
      container.style.backgroundColor = 'var(--c-surface)';
      container.style.borderBottom = '1px solid var(--c-border)';
      container.className = 'inline-edit-modal-container';

      // Insert view zone at the selection start line (or line 1 if no selection)
      const lineNumber = selectionRange?.startLine ?? 1;
      onInsertViewZone(lineNumber, container, MODAL_HEIGHT);

      // Set state to trigger re-render with portal
      setPortalContainer(container);

      // Focus input after view zone is inserted
      setTimeout(() => {
        inputRef.current?.focus();
      }, 150);
    } else {
      // Remove view zone when closed
      onRemoveViewZone();
      setPortalContainer(null);
    }

    return () => {
      if (!isOpen) {
        onRemoveViewZone();
      }
    };
  }, [isOpen, selectionRange, onInsertViewZone, onRemoveViewZone]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setInputValue('');
      setMessages([]);
      setHasPendingSuggestion(false);
      setIsStreaming(false);
    }
  }, [isOpen]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        if (hasPendingSuggestion) {
          handleReject();
        } else {
          onClose();
        }
      }
      // Accept with Cmd/Ctrl+Enter
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && isOpen && hasPendingSuggestion) {
        e.preventDefault();
        handleAccept();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, hasPendingSuggestion]);

  const handleSend = useCallback(async () => {
    if (!inputValue.trim() || isStreaming) return;

    const userPrompt = inputValue.trim();
    
    // Add user message to history
    const userMessage: Message = { role: 'user', content: userPrompt };
    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    setIsStreaming(true);

    // Build the prompt for the LLM
    const hasSelection = selectedCode.trim().length > 0;
    
    const systemPrompt = `You are a LaTeX editing assistant. The user is working on a LaTeX document and needs help with inline edits.`;
    
    let contextPrompt: string;
    if (hasSelection && selectionRange) {
      contextPrompt = `The user has selected the following LaTeX code (lines ${selectionRange.startLine}-${selectionRange.endLine}):

\`\`\`latex
${selectedCode}
\`\`\`

Full document context:
\`\`\`latex
${fullDocument}
\`\`\`

User request: ${userPrompt}

${editMode === 'edit' 
  ? 'Please provide the edited version of the SELECTED code only. Return ONLY the replacement code wrapped in a latex code block, no explanations.'
  : 'Please answer the user\'s question about this code. If suggesting changes, wrap the code in a latex code block.'}`;
    } else {
      contextPrompt = `Full LaTeX document:
\`\`\`latex
${fullDocument}
\`\`\`

User request: ${userPrompt}

${editMode === 'edit'
  ? 'Please provide the edited version of the document. Return the complete updated document wrapped in a latex code block, no explanations.'
  : 'Please answer the user\'s question. If suggesting changes, wrap the code in a latex code block.'}`;
    }

    // Set up abort controller
    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch(`${API_BASE_URL}/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chatId: `inline-edit-${Date.now()}`,
          messages: [
            ...messages.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content: contextPrompt },
          ],
          systemPrompt,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed with status ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let assistantContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Process SSE events
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const jsonStr = line.slice(6);
            try {
              const event = JSON.parse(jsonStr);
              if (event.type === 'token') {
                assistantContent += event.content;
              } else if (event.type === 'error') {
                throw new Error(event.error);
              }
            } catch {
              // Ignore parse errors
            }
          }
        }
      }

      // Add assistant response to messages
      const assistantMessage: Message = { role: 'assistant', content: assistantContent };
      setMessages(prev => [...prev, assistantMessage]);

      // Extract LaTeX from response and show inline diff in editor
      const extractedCode = extractLatexFromMessage(assistantContent);
      if (extractedCode) {
        // Determine what text to diff against
        const originalText = hasSelection ? selectedCode : fullDocument;
        onShowDiff(originalText, extractedCode);
        setHasPendingSuggestion(true);
      }

    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error('Inline edit error:', error);
      const errorMessage: Message = { 
        role: 'assistant', 
        content: `Error: ${error.message || 'Failed to get response'}` 
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }, [inputValue, isStreaming, selectedCode, fullDocument, selectionRange, editMode, messages, onShowDiff]);

  const handleAccept = useCallback(() => {
    if (hasPendingSuggestion) {
      onAccept();
      onClose();
    }
  }, [hasPendingSuggestion, onAccept, onClose]);

  const handleReject = useCallback(() => {
    onReject();
    onClose();
  }, [onReject, onClose]);

  const handleFollowUp = useCallback(() => {
    // Clear pending suggestion but keep modal open for follow-up
    onClearDiff();
    setHasPendingSuggestion(false);
    followUpInputRef.current?.focus();
  }, [onClearDiff]);

  // Extract LaTeX code from AI message
  const extractLatexFromMessage = (content: string): string | null => {
    const latexBlockRegex = /```(?:latex|tex)?\s*\n?([\s\S]*?)```/i;
    const match = content.match(latexBlockRegex);
    if (match && match[1]) {
      const extracted = match[1].trim();
      if (extracted.length > 0) {
        return extracted;
      }
    }
    return null;
  };

  // Get the last user message for display
  const lastUserMessage = messages.filter(m => m.role === 'user').slice(-1)[0];

  if (!isOpen || !portalContainer) return null;

  // Render modal content into the view zone container
  return createPortal(
    <div
      className="w-full bg-surface border-b border-border"
      style={{
        height: MODAL_HEIGHT,
        minHeight: MODAL_HEIGHT,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        zIndex: 10,
        backgroundColor: 'var(--c-surface)',
        borderBottomColor: 'var(--c-border)',
      }}
    >
      {/* Top row: Previous message (if pending) OR input + actions */}
      {hasPendingSuggestion && lastUserMessage ? (
        <div className="px-3 h-9 flex items-center justify-between border-b border-border bg-surface-muted">
          <span className="text-xs text-text-muted truncate flex-1 mr-4">
            {lastUserMessage.content}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleReject}
            >
              Reject
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleAccept}
            >
              Accept
            </Button>
            <button
              onClick={onClose}
              className="p-1 ml-1 text-text-subtle hover:text-text hover:bg-background rounded-xs transition-colors duration-100"
              aria-label="Close"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      ) : (
        <div className="px-3 h-9 flex items-center gap-2 border-b border-border">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={isStreaming}
            placeholder={selectedCode ? "Edit selected code" : "Edit document"}
            className="flex-1 px-0 py-0 text-sm bg-transparent border-none text-text placeholder:text-text-subtle focus:outline-none font-ui"
          />
          <button
            onClick={onClose}
            className="p-1 text-text-subtle hover:text-text hover:bg-surface-muted rounded-xs transition-colors duration-100"
            aria-label="Close"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Follow-up row */}
      {hasPendingSuggestion && (
        <div className="px-3 h-8 flex items-center border-b border-border">
          <input
            ref={followUpInputRef}
            type="text"
            placeholder="Add a follow-up"
            className="w-full px-0 py-0 text-sm bg-transparent border-none text-text placeholder:text-text-subtle focus:outline-none font-ui"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && e.currentTarget.value.trim()) {
                e.preventDefault();
                setInputValue(e.currentTarget.value);
                handleFollowUp();
                setTimeout(() => {
                  setInputValue(e.currentTarget.value);
                  handleSend();
                }, 0);
              }
            }}
          />
        </div>
      )}

      {/* Bottom toolbar */}
      <div className="px-3 h-8 flex items-center justify-between">
        {/* Left side: Model picker */}
        <div className="flex items-center gap-1.5">
          <select
            className="h-6 px-2 text-xs bg-surface-muted border border-border rounded-xs text-text-muted focus:outline-none focus:shadow-focus cursor-pointer font-ui transition-shadow duration-100"
            defaultValue="auto"
          >
            <option value="auto">Auto</option>
            <option value="claude-sonnet">Claude Sonnet</option>
          </select>
        </div>

        {/* Right side: Mode selector and send button */}
        <div className="flex items-center gap-1.5">
          <select
            value={editMode}
            onChange={(e) => setEditMode(e.target.value as EditMode)}
            className="h-6 px-2 text-xs bg-surface-muted border border-border rounded-xs text-text-muted focus:outline-none focus:shadow-focus cursor-pointer font-ui transition-shadow duration-100"
          >
            <option value="edit">Edit Selection</option>
            <option value="question">Quick Question</option>
          </select>

          {!hasPendingSuggestion && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleSend}
              disabled={!inputValue.trim() || isStreaming}
              isLoading={isStreaming}
              className="!h-6 !px-1.5"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </Button>
          )}
        </div>
      </div>
    </div>,
    portalContainer
  );
}
