/**
 * AiChatPanel.tsx
 *
 * AI chat panel component.
 * Agentic interface for LaTeX editor assistance.
 * Supports Claude models, file mentions, tool use, and inline diffs.
 * 
 * @ mentions:
 * - Type @ in the input to trigger a dropdown next to your cursor
 * - Dropdown intelligently opens up/down based on input position
 * - Selected mentions are inserted inline as @filename
 * - Mentions are visually highlighted in sent messages
 */

import { useState, useRef, useEffect, useCallback, useImperativeHandle, forwardRef, useMemo } from 'react';
import { nanoid } from 'nanoid';
import { diffLines, Change } from 'diff';
import {
  SparklesIcon,
  XIcon,
  PlusIcon,
  ClockIcon,
  ChevronDownIcon,
  ImageIcon,
  ArrowUpIcon,
  CheckIcon,
  FileTextIcon,
  AtSignIcon,
  FileCodeIcon,
  Loader2Icon,
  TrashIcon,
  ChevronUpIcon,
} from 'lucide-react';
import { useProject } from '../contexts/ProjectContext';
import { usePendingChangesContext } from '../contexts/PendingChangesContext';
import PendingChangesBar from './chat/PendingChangesBar';
import MarkdownRenderer from './chat/MarkdownRenderer';

// Available AI models - Claude only
const AI_MODELS = [
  { id: 'claude-sonnet-4-5', name: 'Sonnet 4.5', description: 'Fast & capable' },
  { id: 'claude-opus-4-5', name: 'Opus 4.5', description: 'Most powerful' },
  { id: 'claude-haiku-4-5', name: 'Haiku 4.5', description: 'Fastest' },
];

// Tool types for agentic actions
type ToolAction = {
  id: string;
  type: 'read_file' | 'edit_file' | 'search' | 'compile' | 'web_search';
  name: string;
  description: string;
  status: 'pending' | 'running' | 'complete' | 'error';
  result?: string;
  timestamp: number;
};

// Message content types
type ContentBlock =
  | { type: 'text'; content: string }
  | { type: 'thinking'; content: string; isComplete?: boolean }
  | { type: 'tool'; action: ToolAction }
  | { type: 'diff'; diffId: string };

// Message state type
type MessageState = 'pending' | 'accepted' | 'rejected';

// File mention type
type FileMention = {
  type: 'file' | 'section';
  name: string;
  path?: string;
  lineNumber?: number;
  content?: string;
};

// Message type with rich content
type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  blocks?: ContentBlock[];
  images?: string[];
  mentions?: FileMention[];
  checkpointId?: string;
  diffId?: string;
  state?: MessageState;
  timestamp: number;
};

type ChatSession = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
};

type Checkpoint = {
  id: string;
  editorState: string;
  messageId: string;
  createdAt: number;
};

type DiffResult = {
  id: string;
  checkpointId: string;
  messageId: string;
  checkpointContent: string;
  suggestedContent: string;
  changes: Change[];
  createdAt: number;
};

const API_BASE_URL = 'http://localhost:3001';

// Tool action component
function ToolActionItem({ action, onFileClick }: { action: ToolAction; onFileClick?: (fileName: string) => void }) {
  const [isExpanded, setIsExpanded] = useState(false);

  const isError = action.status === 'error';
  const isRunning = action.status === 'pending' || action.status === 'running';

  // Extract filename from description (e.g., "Read main.tex" -> "main.tex")
  const extractFileName = (description: string): string | null => {
    const match = description.match(/(?:Read|Edit|Edited)\s+(.+)$/i);
    return match ? match[1] : null;
  };

  const fileName = extractFileName(action.description);

  // For successful completions, just show the action with clickable filename
  if (action.status === 'complete' && !isError) {
    const actionVerb = action.type === 'read_file' ? 'Read' :
                       action.type === 'edit_file' ? 'Edited' :
                       action.description.split(' ')[0];

    return (
      <div className="my-1 flex items-center gap-1.5 text-xs text-text-muted">
        <span>{actionVerb}</span>
        {fileName ? (
          <button
            onClick={() => onFileClick?.(fileName)}
            className="font-medium text-accent hover:text-accent-strong hover:underline transition-colors"
          >
            {fileName}
          </button>
        ) : (
          <span className="font-medium">{action.description}</span>
        )}
      </div>
    );
  }

  // For running state, show with spinner
  if (isRunning) {
    return (
      <div className="my-1 flex items-center gap-1.5 text-xs text-text-muted">
        <Loader2Icon className="w-3 h-3 animate-spin text-accent" />
        <span>{action.description}</span>
      </div>
    );
  }

  // For errors, show "Attempted to..." with expandable error
  return (
    <div className="my-1.5">
      <button
        onClick={() => action.result && setIsExpanded(!isExpanded)}
        className={`flex items-center gap-1.5 text-xs transition-colors ${
          action.result ? 'hover:bg-surface-muted cursor-pointer rounded-sharp px-1.5 py-0.5 -mx-1.5' : 'cursor-default'
        }`}
      >
        <span className="text-text-muted">Attempted to {action.type === 'read_file' ? 'read' : action.type === 'edit_file' ? 'edit' : 'run'}</span>
        <span className="font-medium text-danger">{fileName || action.name}</span>
        {action.result && (
          isExpanded ? (
            <ChevronUpIcon className="w-3 h-3 text-text-subtle" />
          ) : (
            <ChevronDownIcon className="w-3 h-3 text-text-subtle" />
          )
        )}
      </button>
      {isExpanded && action.result && (
        <div className="mt-1 px-2.5 py-2 bg-danger-surface/30 border border-danger/20 rounded-sharp text-2xs font-mono text-danger max-h-32 overflow-y-auto">
          {action.result}
        </div>
      )}
    </div>
  );
}

// Compact diff preview component
interface DiffPreviewProps {
  diff: DiffResult;
  state: MessageState;
  onAccept: () => void;
  onReject: () => void;
}

function DiffPreview({ diff, state, onAccept, onReject }: DiffPreviewProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const isAccepted = state === 'accepted';
  const isRejected = state === 'rejected';
  const isPending = state === 'pending';

  const addedLines = diff.changes.filter(c => c.added).reduce((sum, c) => sum + (c.value.match(/\n/g)?.length || 1), 0);
  const removedLines = diff.changes.filter(c => c.removed).reduce((sum, c) => sum + (c.value.match(/\n/g)?.length || 1), 0);

  return (
    <div className="my-2 border border-border rounded-sharp overflow-hidden bg-surface">
      <div
        className="h-8 px-3 bg-surface-muted/50 border-b border-border flex items-center justify-between cursor-pointer hover:bg-surface-muted transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <FileCodeIcon className="w-3.5 h-3.5 text-text-muted" />
          <span className="text-xs font-medium text-text">Changes</span>
          <span className="text-2xs text-success font-mono">+{addedLines}</span>
          <span className="text-2xs text-danger font-mono">-{removedLines}</span>
        </div>
        <div className="flex items-center gap-2">
          {isAccepted && (
            <span className="flex items-center gap-1 text-2xs text-success font-medium">
              <CheckIcon className="w-3 h-3" />
              Applied
            </span>
          )}
          {isRejected && (
            <span className="flex items-center gap-1 text-2xs text-text-subtle font-medium">
              <XIcon className="w-3 h-3" />
              Rejected
            </span>
          )}
          {isExpanded ? (
            <ChevronUpIcon className="w-3.5 h-3.5 text-text-subtle" />
          ) : (
            <ChevronDownIcon className="w-3.5 h-3.5 text-text-subtle" />
          )}
        </div>
      </div>

      {isExpanded && (
        <>
          <div className="max-h-[200px] overflow-y-auto">
            <div className="font-mono text-2xs">
              {diff.changes.map((change, index) => {
                const lines = change.value.split('\n');
                const displayLines = change.value.endsWith('\n') ? lines.slice(0, -1) : lines;

                return (
                  <div key={index}>
                    {displayLines.map((line: string, lineIndex: number) => {
                      if (change.added) {
                        return (
                          <div
                            key={`${index}-${lineIndex}`}
                            className="px-2 py-px bg-success-surface text-success border-l-2 border-success flex"
                          >
                            <span className="w-3 text-success/50 select-none">+</span>
                            <span className="flex-1 truncate">{line || '\u00A0'}</span>
                          </div>
                        );
                      } else if (change.removed) {
                        return (
                          <div
                            key={`${index}-${lineIndex}`}
                            className="px-2 py-px bg-danger-surface text-danger border-l-2 border-danger flex"
                          >
                            <span className="w-3 text-danger/50 select-none">-</span>
                            <span className="flex-1 truncate">{line || '\u00A0'}</span>
                          </div>
                        );
                      } else {
                        return (
                          <div
                            key={`${index}-${lineIndex}`}
                            className="px-2 py-px text-text-muted flex"
                          >
                            <span className="w-3 select-none">&nbsp;</span>
                            <span className="flex-1 truncate">{line || '\u00A0'}</span>
                          </div>
                        );
                      }
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {isPending && (
            <div className="px-2 py-2 border-t border-border flex gap-1.5 bg-surface">
              <button
                onClick={onAccept}
                className="flex-1 h-7 flex items-center justify-center gap-1 bg-success/90 hover:bg-success text-white text-xs font-medium rounded-sharp transition-colors"
              >
                <CheckIcon className="w-3 h-3" />
                Apply
              </button>
              <button
                onClick={onReject}
                className="flex-1 h-7 flex items-center justify-center gap-1 bg-surface-muted hover:bg-background text-text-muted text-xs font-medium rounded-sharp border border-border transition-colors"
              >
                <XIcon className="w-3 h-3" />
                Reject
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Inline mention chip component (for display in messages)
function InlineMention({ mention }: { mention: FileMention }) {
  return (
    <span className="inline-flex items-center px-1 py-0 bg-accent/10 text-accent rounded font-medium">
      @{mention.name}
    </span>
  );
}

// File mention dropdown component
interface MentionDropdownProps {
  query: string;
  files: { name: string; path: string; content?: string }[];
  sections: { name: string; lineNumber: number }[];
  onSelect: (mention: FileMention) => void;
  onClose: () => void;
  position: { top: number; left: number };
  openDirection: 'up' | 'down';
}

function MentionDropdown({ query, files, sections, onSelect, onClose, position, openDirection }: MentionDropdownProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const filteredFiles = files.filter(f =>
    f.name.toLowerCase().includes(query.toLowerCase())
  );
  const filteredSections = sections.filter(s =>
    s.name.toLowerCase().includes(query.toLowerCase())
  );

  const allItems = [
    ...filteredFiles.map(f => ({ type: 'file' as const, ...f })),
    ...filteredSections.map(s => ({ type: 'section' as const, name: s.name, lineNumber: s.lineNumber })),
  ];

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(i => Math.min(i + 1, allItems.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(i => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && allItems[selectedIndex]) {
        e.preventDefault();
        const item = allItems[selectedIndex];
        onSelect({
          type: item.type,
          name: item.name,
          path: 'path' in item ? item.path : undefined,
          lineNumber: 'lineNumber' in item ? item.lineNumber : undefined,
          content: 'content' in item ? item.content : undefined,
        });
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [allItems, selectedIndex, onSelect, onClose]);

  const dropdownStyle = openDirection === 'down'
    ? { top: position.top, left: position.left }
    : { bottom: position.top, left: position.left };

  if (allItems.length === 0) {
    return (
      <div
        className="fixed z-50 w-56 bg-surface border border-border rounded-sharp shadow-elevated py-2 px-3"
        style={dropdownStyle}
      >
        <span className="text-xs text-text-subtle">No matches</span>
      </div>
    );
  }

  return (
    <div
      className="fixed z-50 w-56 bg-surface border border-border rounded-sharp shadow-elevated py-1 max-h-40 overflow-y-auto"
      style={dropdownStyle}
    >
      {filteredFiles.length > 0 && (
        <>
          <div className="px-2 py-1 text-2xs font-medium text-text-subtle uppercase tracking-wider">Files</div>
          {filteredFiles.map((file, index) => (
            <button
              key={`file-${file.path}`}
              onClick={() => onSelect({
                type: 'file',
                name: file.name,
                path: file.path,
                content: file.content,
              })}
              className={`w-full flex items-center gap-2 px-2 py-1 text-left transition-colors ${
                selectedIndex === index ? 'bg-accent-muted text-accent' : 'text-text hover:bg-surface-muted'
              }`}
            >
              <FileTextIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="text-xs truncate">{file.name}</span>
            </button>
          ))}
        </>
      )}
      {filteredSections.length > 0 && (
        <>
          <div className="px-2 py-1 text-2xs font-medium text-text-subtle uppercase tracking-wider border-t border-border mt-1 pt-1">Sections</div>
          {filteredSections.map((section, index) => (
            <button
              key={`section-${section.lineNumber}`}
              onClick={() => onSelect({
                type: 'section',
                name: section.name,
                lineNumber: section.lineNumber,
              })}
              className={`w-full flex items-center gap-2 px-2 py-1 text-left transition-colors ${
                selectedIndex === filteredFiles.length + index ? 'bg-accent-muted text-accent' : 'text-text hover:bg-surface-muted'
              }`}
            >
              <AtSignIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="text-xs truncate flex-1">{section.name}</span>
              <span className="text-2xs text-text-subtle font-mono">L{section.lineNumber}</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}

// User message component with inline mentions
function UserMessage({ message }: { message: Message }) {
  // Parse content to replace @mentions with inline chips
  const renderContent = () => {
    if (!message.mentions || message.mentions.length === 0) {
      return <span>{message.content}</span>;
    }

    // Split text by @mentions (with various prefixes) and render with chips
    const parts: (string | JSX.Element)[] = [];
    let remainingText = message.content;
    let keyCounter = 0;

    message.mentions.forEach((mention) => {
      // Look for @filename
      const pattern = `@${mention.name}`;
      const index = remainingText.indexOf(pattern);
      
      if (index !== -1) {
        // Add text before mention
        if (index > 0) {
          parts.push(remainingText.substring(0, index));
        }
        
        // Add mention chip
        parts.push(<InlineMention key={keyCounter++} mention={mention} />);
        
        // Update remaining text
        remainingText = remainingText.substring(index + pattern.length);
      }
    });

    // Add any remaining text
    if (remainingText) {
      parts.push(remainingText);
    }

    return <>{parts}</>;
  };

  return (
    <div className="flex flex-col items-end gap-1.5">
      {message.images && message.images.length > 0 && (
        <div className="flex flex-wrap gap-1.5 max-w-[85%] justify-end">
          {message.images.map((img, i) => (
            <img
              key={i}
              src={img}
              alt="Uploaded"
              className="max-w-24 max-h-24 rounded-sharp border border-border object-cover"
            />
          ))}
        </div>
      )}
      <div className="max-w-[85%] rounded-sharp px-3 py-2 bg-text text-surface text-base leading-relaxed">
        {renderContent()}
      </div>
    </div>
  );
}

// Assistant message component
function AssistantMessage({
  message,
  diff,
  onAcceptDiff,
  onRejectDiff,
  onFileClick
}: {
  message: Message;
  diff: DiffResult | null;
  onAcceptDiff: () => void;
  onRejectDiff: () => void;
  onFileClick?: (fileName: string) => void;
}) {

  const renderBlocks = () => {
    if (!message.blocks || message.blocks.length === 0) {
      // No blocks, just show content if any
      if (!message.content) {
        return (
          <div className="flex items-center gap-2 text-text-muted">
            <Loader2Icon className="w-3.5 h-3.5 animate-spin" />
            <span className="text-sm">Thinking...</span>
          </div>
        );
      }
      return (
        <MarkdownRenderer
          content={message.content}
          hideLatexBlocks={true}
        />
      );
    }

    return message.blocks.map((block, index) => {
      switch (block.type) {
        case 'thinking':
          if (!block.isComplete) {
            return (
              <div key={index} className="flex items-center gap-2 text-text-muted py-1">
                <Loader2Icon className="w-3.5 h-3.5 animate-spin text-accent" />
                <span className="text-sm">Analyzing...</span>
              </div>
            );
          }
          return null; // Hide completed thinking blocks for cleaner UI
        case 'tool':
          return <ToolActionItem key={index} action={block.action} onFileClick={onFileClick} />;
        case 'text':
          return (
            <MarkdownRenderer
              key={index}
              content={block.content}
              hideLatexBlocks={true}
            />
          );
        default:
          return null;
      }
    });
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="max-w-[95%] rounded-sharp px-3 py-2.5 bg-surface text-text relative">
        {renderBlocks()}
      </div>

      {diff && (
        <div className="max-w-[95%] w-full">
          <DiffPreview
            diff={diff}
            state={message.state || 'pending'}
            onAccept={onAcceptDiff}
            onReject={onRejectDiff}
          />
        </div>
      )}
    </div>
  );
}

// Input component
interface ChatInputProps {
  inputValue: string;
  onInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  isStreaming: boolean;
  selectedModel: string;
  onModelChange: (model: string) => void;
  uploadedImages: string[];
  onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: (index: number) => void;
  showMentionDropdown: boolean;
  mentionQuery: string;
  mentionPosition: { top: number; left: number };
  projectFiles: { name: string; path: string; content?: string }[];
  documentSections: { name: string; lineNumber: number }[];
  onMentionSelect: (mention: FileMention) => void;
  onCloseMentionDropdown: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  fileInputRef: React.RefObject<HTMLInputElement>;
  isNewChat?: boolean;
}

function ChatInput({
  inputValue,
  onInputChange,
  onSend,
  isStreaming,
  selectedModel,
  onModelChange,
  uploadedImages,
  onImageUpload,
  onRemoveImage,
  showMentionDropdown,
  mentionQuery,
  mentionPosition,
  projectFiles,
  documentSections,
  onMentionSelect,
  onCloseMentionDropdown,
  inputRef,
  fileInputRef,
  isNewChat,
}: ChatInputProps) {
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const modelButtonRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Helper function to render text with styled @ mentions (simple colored text only)
  const renderStyledText = (text: string) => {
    if (!text) return <span>&nbsp;</span>;

    // Find all @ mentions (files and sections)
    const allFiles = [...projectFiles, ...documentSections.map(s => ({ name: s.name, path: '' }))];
    const parts: (string | JSX.Element)[] = [];
    let lastIndex = 0;
    let keyCounter = 0;

    // Create a regex to match @mentions
    const mentionPattern = /@(\S+)/g;
    let match;

    while ((match = mentionPattern.exec(text)) !== null) {
      const mentionName = match[1];
      const matchStart = match.index;
      
      // Check if this is a valid file/section name
      const isValidMention = allFiles.some(f => f.name === mentionName);
      
      if (isValidMention) {
        // Add text before mention (normal text color)
        if (matchStart > lastIndex) {
          parts.push(<span key={`text-${keyCounter}`} className="text-text">{text.substring(lastIndex, matchStart)}</span>);
          keyCounter++;
        }
        
        // Add styled mention (just blue text, no padding/background)
        parts.push(
          <span key={`mention-${keyCounter}`} className="text-accent">
            @{mentionName}
          </span>
        );
        keyCounter++;
        
        lastIndex = matchStart + match[0].length;
      }
    }

    // Add remaining text
    if (lastIndex < text.length) {
      parts.push(<span key={`text-${keyCounter}`} className="text-text">{text.substring(lastIndex)}</span>);
    }

    return parts.length > 0 ? <>{parts}</> : <span className="text-text">{text}</span>;
  };

  // Sync scroll between textarea and overlay
  const handleScroll = () => {
    if (inputRef.current && overlayRef.current) {
      overlayRef.current.scrollTop = inputRef.current.scrollTop;
    }
  };

  return (
    <div className={`px-3 py-3 ${isNewChat ? '' : 'border-t border-border'} flex-shrink-0`}>
      {/* Uploaded images preview */}
      {uploadedImages.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {uploadedImages.map((img, index) => (
            <div key={index} className="relative group">
              <img
                src={img}
                alt="Upload preview"
                className="w-12 h-12 rounded-sharp object-cover border border-border"
              />
              <button
                onClick={() => onRemoveImage(index)}
                className="absolute -top-1 -right-1 w-4 h-4 bg-danger text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <XIcon className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="relative flex flex-col bg-background border border-border rounded-sharp overflow-hidden focus-within:border-border-strong transition-colors">
        {/* Styled overlay for all text with mentions highlighted */}
        <div
          ref={overlayRef}
          className="absolute inset-0 px-3 pt-3 pb-3 text-base pointer-events-none overflow-hidden whitespace-pre-wrap break-words"
          style={{ 
            minHeight: '44px', 
            maxHeight: '120px',
            zIndex: 1,
            lineHeight: '1.5',
            fontFamily: 'var(--font-family-ui)',
            wordBreak: 'break-word',
          }}
          aria-hidden="true"
        >
          {renderStyledText(inputValue)}
        </div>

        {/* Textarea with transparent text (caret still visible) */}
        <textarea
          ref={inputRef as any}
          value={inputValue}
          onChange={onInputChange}
          onScroll={handleScroll}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !showMentionDropdown) {
              e.preventDefault();
              onSend();
            }
          }}
          disabled={isStreaming}
          placeholder={isStreaming ? 'Generating...' : 'Ask anything... (@ to mention files)'}
          rows={1}
          className={`relative w-full px-3 pt-3 pb-3 text-base resize-none bg-transparent placeholder:text-text-subtle focus-visible:outline-none ${
            isStreaming ? 'opacity-50 cursor-not-allowed' : ''
          }`}
          style={{ 
            minHeight: '44px', 
            maxHeight: '120px',
            color: 'transparent',
            caretColor: 'var(--c-text)',
            zIndex: 2,
            lineHeight: '1.5',
            wordBreak: 'break-word',
          }}
        />

        {/* Bottom toolbar */}
        <div className="px-2 py-1.5 flex items-center justify-between border-t border-border bg-surface-muted/30">
          {/* Model selector */}
          <div className="relative">
            <button
              ref={modelButtonRef}
              onClick={(e) => {
                e.stopPropagation();
                setShowModelDropdown(!showModelDropdown);
              }}
              className="flex items-center gap-1 px-2 py-1 text-xs text-text-muted hover:text-text rounded-sharp transition-colors"
            >
              <SparklesIcon className="w-3 h-3" />
              <span className="font-medium">{AI_MODELS.find(m => m.id === selectedModel)?.name}</span>
              <ChevronDownIcon className="w-3 h-3" />
            </button>

            {showModelDropdown && (
              <div className={`fixed w-48 bg-surface border border-border rounded-sharp shadow-elevated z-[100] py-1`}
                style={(() => {
                  // Get button position for fixed positioning
                  const buttonRect = modelButtonRef.current?.getBoundingClientRect();
                  if (buttonRect) {
                    if (isNewChat) {
                      // Open downward for new chat
                      return {
                        top: `${buttonRect.bottom + 4}px`,
                        left: `${buttonRect.left}px`,
                      };
                    } else {
                      // Open upward for active chat
                      return {
                        bottom: `${window.innerHeight - buttonRect.top + 4}px`,
                        left: `${buttonRect.left}px`,
                      };
                    }
                  }
                  return {};
                })()}
              >
                {AI_MODELS.map((model) => (
                  <button
                    key={model.id}
                    onClick={() => {
                      onModelChange(model.id);
                      setShowModelDropdown(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left transition-colors flex items-center justify-between ${
                      model.id === selectedModel ? 'bg-accent-muted' : 'hover:bg-surface-muted'
                    }`}
                  >
                    <div>
                      <div className={`text-xs font-medium ${model.id === selectedModel ? 'text-accent' : 'text-text'}`}>
                        {model.name}
                      </div>
                      <div className="text-2xs text-text-subtle">{model.description}</div>
                    </div>
                    {model.id === selectedModel && <CheckIcon className="w-3 h-3 text-accent" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={onImageUpload}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 text-text-muted hover:text-text rounded-sharp transition-colors"
              title="Upload image"
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            <button
              onClick={onSend}
              disabled={isStreaming || (!inputValue.trim() && uploadedImages.length === 0)}
              className={`w-7 h-7 flex items-center justify-center rounded-full transition-all ${
                isStreaming || (!inputValue.trim() && uploadedImages.length === 0)
                  ? 'bg-surface-muted text-text-subtle cursor-not-allowed'
                  : 'bg-text text-surface hover:bg-text/90'
              }`}
              title="Send message"
            >
              {isStreaming ? (
                <Loader2Icon className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowUpIcon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {showMentionDropdown && (
        <MentionDropdown
          query={mentionQuery}
          files={projectFiles}
          sections={documentSections}
          onSelect={onMentionSelect}
          onClose={onCloseMentionDropdown}
          position={mentionPosition}
          openDirection={isNewChat ? 'down' : 'up'}
        />
      )}
    </div>
  );
}

// Recent chats component for empty state
function RecentChats({
  sessions,
  onSelect,
  onViewAll,
}: {
  sessions: ChatSession[];
  onSelect: (id: string) => void;
  onViewAll: () => void;
}) {
  const formatTime = (timestamp: number): string => {
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m`;
    if (hours < 24) return `${hours}h`;
    if (days < 7) return `${days}d`;
    return new Date(timestamp).toLocaleDateString();
  };

  if (sessions.length === 0) return null;

  return (
    <div className="px-3 pb-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-2xs font-medium text-text-subtle uppercase tracking-wider">Recent</span>
        {sessions.length > 3 && (
          <button
            onClick={onViewAll}
            className="text-2xs text-accent hover:text-accent-strong font-medium"
          >
            View all
          </button>
        )}
      </div>
      <div className="space-y-0.5">
        {sessions.slice(0, 3).map((session) => (
          <button
            key={session.id}
            onClick={() => onSelect(session.id)}
            className="w-full flex items-center justify-between px-2.5 py-2 text-left hover:bg-surface-muted rounded-sharp transition-colors group"
          >
            <span className="text-sm text-text truncate flex-1 mr-2">{session.title}</span>
            <span className="text-2xs text-text-subtle flex-shrink-0">{formatTime(session.updatedAt)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface AiChatPanelProps {
  editorValue: string;
  setEditorValue: (value: string) => void;
}

export interface AiChatPanelRef {
  restoreCheckpoint: (checkpointId: string) => boolean;
  getDiff: (messageId: string) => DiffResult | null;
}

const AiChatPanel = forwardRef<AiChatPanelRef, AiChatPanelProps>(
  ({ editorValue, setEditorValue }, ref) => {
  const { currentProject, currentFile, setCurrentFile } = useProject();
  const pendingChangesContext = usePendingChangesContext();

  // Handle clicking on a file name to open it in the editor
  const handleFileClick = useCallback((fileName: string) => {
    if (!currentProject) return;
    const file = currentProject.files.find(f => f.name === fileName);
    if (file) {
      setCurrentFile(file);
    }
  }, [currentProject, setCurrentFile]);

  // Subscribe to accept/reject events to update message states
  // This ensures chat UI reflects changes made from the editor
  useEffect(() => {
    const unsubscribeAccept = pendingChangesContext.subscribeToAccept((change) => {
      setSessions((prev) =>
        prev.map((session) => ({
          ...session,
          messages: session.messages.map((msg) =>
            msg.id === change.messageId
              ? { ...msg, state: 'accepted' as MessageState }
              : msg
          ),
        }))
      );
    });

    const unsubscribeReject = pendingChangesContext.subscribeToReject((change) => {
      setSessions((prev) =>
        prev.map((session) => ({
          ...session,
          messages: session.messages.map((msg) =>
            msg.id === change.messageId
              ? { ...msg, state: 'rejected' as MessageState }
              : msg
          ),
        }))
      );
    });

    return () => {
      unsubscribeAccept();
      unsubscribeReject();
    };
  }, [pendingChangesContext]);

  const initialSession: ChatSession = {
    id: nanoid(10),
    title: 'New Chat',
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const [sessions, setSessions] = useState<ChatSession[]>([initialSession]);
  const [activeSessionIds, setActiveSessionIds] = useState<string[]>([initialSession.id]);
  const [activeSessionId, setActiveSessionId] = useState<string>(initialSession.id);
  const [inputValue, setInputValue] = useState('');
  const [selectedModel, setSelectedModel] = useState(AI_MODELS[0].id);
  const [isStreaming, setIsStreaming] = useState(false);
  const [checkpoints, setCheckpoints] = useState<Map<string, Checkpoint>>(new Map());
  const [diffs, setDiffs] = useState<Map<string, DiffResult>>(new Map());
  const [showHistoryDropdown, setShowHistoryDropdown] = useState(false);
  const [showOptionsDropdown, setShowOptionsDropdown] = useState(false);
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [mentions, setMentions] = useState<FileMention[]>([]);
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionPosition, setMentionPosition] = useState({ top: 0, left: 0 });
  const [historyPage, setHistoryPage] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Get files and sections for mentions
  const projectFiles = useMemo(() => {
    return currentProject?.files
      .filter(f => f.type === 'file')
      .map(f => ({ name: f.name, path: f.path, content: f.content })) || [];
  }, [currentProject]);

  const documentSections = useMemo(() => {
    if (!currentFile?.content) return [];

    const sections: { name: string; lineNumber: number }[] = [];
    const lines = currentFile.content.split('\n');
    const sectionRegex = /\\(section|subsection|subsubsection)\*?\{([^}]+)\}/;

    lines.forEach((line, index) => {
      const match = line.match(sectionRegex);
      if (match) {
        sections.push({ name: match[2], lineNumber: index + 1 });
      }
    });

    return sections;
  }, [currentFile]);

  // Generate short title using Claude Haiku
  const generateTitle = useCallback(async (text: string): Promise<string> => {
    if (!text || !text.trim()) return 'New Chat';

    try {
      const response = await fetch(`${API_BASE_URL}/ai/generate-title`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      });

      if (!response.ok) {
        throw new Error('Failed to generate title');
      }

      const data = await response.json();
      return data.title || 'New Chat';
    } catch (error) {
      console.error('Title generation error:', error);
      
      // Fallback to simple local generation
      const words = text.trim().split(/\s+/).slice(0, 5);
      let title = words.join(' ');
      if (title.length > 30) {
        title = title.substring(0, 30) + '...';
      }
      return title || 'New Chat';
    }
  }, []);

  // Extract LaTeX code from AI message content
  const extractLatexFromMessage = (content: string): string | null => {
    const latexBlockRegex = /```(?:latex|tex)?\s*\n?([\s\S]*?)```/i;
    const match = content.match(latexBlockRegex);
    if (match && match[1]) {
      const extracted = match[1].trim();
      if (extracted.length > 0) return extracted;
    }
    return null;
  };

  // Generate diff
  const generateDiff = useCallback((
    checkpointId: string,
    messageId: string,
    suggestedContent: string,
    checkpointContent?: string,
    targetFilePath?: string
  ): DiffResult | null => {
    let editorState: string;
    if (checkpointContent) {
      editorState = checkpointContent;
    } else {
      const checkpoint = checkpoints.get(checkpointId);
      if (!checkpoint) return null;
      editorState = checkpoint.editorState;
    }

    const changes = diffLines(editorState, suggestedContent);

    // Determine file name and path
    // Priority: targetFilePath from tool > currentFile > fallback to main.tex
    let fileName = 'main.tex';
    let filePath = currentProject?.mainFile;

    if (targetFilePath) {
      // Extract filename from path (e.g., "main.tex" from "main.tex" or "/path/main.tex")
      fileName = targetFilePath.split('/').pop() || targetFilePath;
      filePath = targetFilePath;
    } else if (currentFile) {
      fileName = currentFile.name;
      filePath = currentFile.path;
    }

    const diffResult: DiffResult = {
      id: nanoid(10),
      checkpointId,
      messageId,
      checkpointContent: editorState,
      suggestedContent,
      changes,
      createdAt: Date.now(),
    };

    setDiffs((prev) => {
      const newMap = new Map(prev);
      newMap.set(messageId, diffResult);
      return newMap;
    });

    // Also add to pending changes context for compilation preview
    if (pendingChangesContext) {
      pendingChangesContext.addChange({
        id: diffResult.id,
        messageId,
        fileName,
        filePath,
        originalContent: editorState,
        suggestedContent,
        changes,
        createdAt: Date.now(),
      });
    }

    return diffResult;
  }, [checkpoints, pendingChangesContext, currentFile, currentProject]);

  useImperativeHandle(ref, () => ({
    restoreCheckpoint: (checkpointId: string): boolean => {
      const checkpoint = checkpoints.get(checkpointId);
      if (!checkpoint) return false;
      setEditorValue(checkpoint.editorState);
      return true;
    },
    getDiff: (messageId: string): DiffResult | null => {
      return diffs.get(messageId) || null;
    },
  }), [checkpoints, setEditorValue, diffs]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const messages = activeSession.messages;
  const isNewChat = messages.length === 0;

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      const scrollHeight = inputRef.current.scrollHeight;
      inputRef.current.style.height = Math.min(scrollHeight, 120) + 'px';
    }
  }, [inputValue]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      // Don't close mention dropdown if clicking inside the textarea
      if (inputRef.current && inputRef.current.contains(e.target as Node)) {
        return;
      }
      setShowHistoryDropdown(false);
      setShowOptionsDropdown(false);
      setShowMentionDropdown(false);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const activeSessions = sessions.filter((s) => activeSessionIds.includes(s.id));
  const pastSessions = sessions
    .filter((s) => !activeSessionIds.includes(s.id) || s.messages.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, activeSessionId]);

  // Calculate cursor position in textarea for dropdown placement
  const getCursorCoordinates = useCallback((textarea: HTMLTextAreaElement, position: number) => {
    try {
      // Create a mirror div to calculate cursor position
      const mirror = document.createElement('div');
      const computed = window.getComputedStyle(textarea);
      
      // Copy textarea styles to mirror and position it at the same location
      const textareaRect = textarea.getBoundingClientRect();
      mirror.style.position = 'absolute';
      mirror.style.top = textareaRect.top + window.scrollY + 'px';
      mirror.style.left = textareaRect.left + window.scrollX + 'px';
      mirror.style.visibility = 'hidden';
      mirror.style.whiteSpace = 'pre-wrap';
      mirror.style.wordWrap = 'break-word';
      mirror.style.font = computed.font;
      mirror.style.padding = computed.padding;
      mirror.style.width = computed.width;
      mirror.style.border = computed.border;
      mirror.style.lineHeight = computed.lineHeight;
      mirror.style.fontSize = computed.fontSize;
      
      document.body.appendChild(mirror);
      
      // Get text before cursor
      const textBeforeCursor = textarea.value.substring(0, position);
      mirror.textContent = textBeforeCursor;
      
      // Add a span at the end to measure position
      const span = document.createElement('span');
      span.textContent = '|';
      mirror.appendChild(span);
      
      const spanRect = span.getBoundingClientRect();
      
      const coordinates = {
        top: spanRect.top - textareaRect.top,
        left: spanRect.left - textareaRect.left,
      };
      
      document.body.removeChild(mirror);
      return coordinates;
    } catch (error) {
      console.error('Error calculating cursor coordinates:', error);
      // Return a fallback position at the start of the textarea
      return { top: 20, left: 0 };
    }
  }, []);

  // Handle @ mention input
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInputValue(value);

    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = value.substring(0, cursorPos);
    const atIndex = textBeforeCursor.lastIndexOf('@');

    if (atIndex !== -1 && (atIndex === 0 || textBeforeCursor[atIndex - 1] === ' ' || textBeforeCursor[atIndex - 1] === '\n')) {
      const query = textBeforeCursor.substring(atIndex + 1);
      
      if (!query.includes(' ') && !query.includes('\n')) {
        setMentionQuery(query);
        setShowMentionDropdown(true);

        if (inputRef.current) {
          try {
            const textareaRect = inputRef.current.getBoundingClientRect();
            const cursorCoords = getCursorCoordinates(inputRef.current, cursorPos);
            
            // Calculate absolute position of cursor
            const absoluteLeft = textareaRect.left + cursorCoords.left;
            const absoluteTop = textareaRect.top + cursorCoords.top;
            
            // For new chats (input at top), dropdown opens DOWN
            // For active chats (input at bottom), dropdown opens UP
            if (isNewChat) {
              // Input at top - open dropdown below
              setMentionPosition({
                top: absoluteTop + 24,
                left: absoluteLeft,
              });
            } else {
              // Input at bottom - open dropdown above (use bottom positioning)
              setMentionPosition({
                top: window.innerHeight - absoluteTop + 4,
                left: absoluteLeft,
              });
            }
          } catch (error) {
            console.error('Error positioning dropdown:', error);
            // Fallback to simple positioning
            const textareaRect = inputRef.current.getBoundingClientRect();
            if (isNewChat) {
              setMentionPosition({
                top: textareaRect.bottom + 4,
                left: textareaRect.left + 12,
              });
            } else {
              setMentionPosition({
                top: window.innerHeight - textareaRect.top + 4,
                left: textareaRect.left + 12,
              });
            }
          }
        }
        return;
      }
    }

    setShowMentionDropdown(false);
  }, [isNewChat, getCursorCoordinates]);

  const handleMentionSelect = useCallback((mention: FileMention) => {
    // Add to mentions list for context
    setMentions(prev => [...prev, mention]);

    const cursorPos = inputRef.current?.selectionStart || 0;
    const textBeforeCursor = inputValue.substring(0, cursorPos);
    const textAfterCursor = inputValue.substring(cursorPos);
    const atIndex = textBeforeCursor.lastIndexOf('@');

    if (atIndex !== -1) {
      // Replace @query with mention (no emoji, just @filename)
      const beforeAt = inputValue.substring(0, atIndex);
      const mentionText = `@${mention.name}`;
      const newValue = beforeAt + mentionText + ' ' + textAfterCursor;
      const newCursorPos = beforeAt.length + mentionText.length + 1;
      
      setInputValue(newValue);
      setShowMentionDropdown(false);
      
      // Set cursor position after the mention
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(newCursorPos, newCursorPos);
        }
      }, 0);
    }
  }, [inputValue]);

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (event) => {
          const base64 = event.target?.result as string;
          setUploadedImages(prev => [...prev, base64]);
        };
        reader.readAsDataURL(file);
      }
    });

    e.target.value = '';
  }, []);

  const removeImage = useCallback((index: number) => {
    setUploadedImages(prev => prev.filter((_, i) => i !== index));
  }, []);

  // Build agentic context with file contents
  const buildContext = useCallback((): { systemContext: string; toolCalls: ToolAction[] } => {
    const toolCalls: ToolAction[] = [];
    let context = '';

    // Add current file context
    if (currentFile?.content) {
      toolCalls.push({
        id: nanoid(8),
        type: 'read_file',
        name: 'read_file',
        description: `Read ${currentFile.name}`,
        status: 'complete',
        result: currentFile.content.substring(0, 500) + (currentFile.content.length > 500 ? '...' : ''),
        timestamp: Date.now(),
      });
    }

    // Add mentioned files
    mentions.forEach(mention => {
      if (mention.type === 'file' && mention.content) {
        toolCalls.push({
          id: nanoid(8),
          type: 'read_file',
          name: 'read_file',
          description: `Read ${mention.name}`,
          status: 'complete',
          result: mention.content.substring(0, 300) + (mention.content.length > 300 ? '...' : ''),
          timestamp: Date.now(),
        });
        context += `\n\n--- ${mention.name} ---\n${mention.content}`;
      } else if (mention.type === 'section' && mention.lineNumber) {
        const lines = editorValue.split('\n');
        const startLine = Math.max(0, mention.lineNumber - 1);
        const endLine = Math.min(lines.length, startLine + 15);
        const sectionContent = lines.slice(startLine, endLine).join('\n');
        context += `\n\n--- Section: ${mention.name} (L${mention.lineNumber}) ---\n${sectionContent}`;
      }
    });

    // Add all project files to context
    if (currentProject?.files) {
      const fileList = currentProject.files
        .filter(f => f.type === 'file')
        .map(f => `- ${f.name}`)
        .join('\n');
      context = `Project files:\n${fileList}\n\nCurrent file: ${currentFile?.name || 'none'}\n${context}`;
    }

    return { systemContext: context, toolCalls };
  }, [currentFile, mentions, editorValue, currentProject]);

  const handleSend = useCallback(async () => {
    if ((!inputValue.trim() && uploadedImages.length === 0) || isStreaming) return;

    const userContent = inputValue.trim();
    const currentSessionId = activeSessionId;

    // Create checkpoint
    const checkpointId = nanoid(10);
    const checkpointEditorState = editorValue;
    const checkpoint: Checkpoint = {
      id: checkpointId,
      editorState: checkpointEditorState,
      messageId: '',
      createdAt: Date.now(),
    };

    // Create user message
    const userMessageId = nanoid(10);
    const userMessage: Message = {
      id: userMessageId,
      role: 'user',
      content: userContent,
      images: uploadedImages.length > 0 ? [...uploadedImages] : undefined,
      mentions: mentions.length > 0 ? [...mentions] : undefined,
      checkpointId: checkpointId,
      timestamp: Date.now(),
    };

    checkpoint.messageId = userMessageId;

    setCheckpoints((prev) => {
      const newMap = new Map(prev);
      newMap.set(checkpointId, checkpoint);
      return newMap;
    });

    // Build context and get tool calls
    const { systemContext, toolCalls } = buildContext();

    // Create assistant message with tool actions
    const assistantMessageId = nanoid(10);
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      blocks: toolCalls.map(tc => ({ type: 'tool' as const, action: tc })),
      checkpointId: checkpointId,
      state: 'pending',
      timestamp: Date.now(),
    };

    setSessions((prev) =>
      prev.map((session) =>
        session.id === currentSessionId
          ? {
              ...session,
              messages: [...session.messages, userMessage, assistantMessage],
              updatedAt: Date.now(),
            }
          : session
      )
    );

    setInputValue('');
    setUploadedImages([]);
    setMentions([]);
    setIsStreaming(true);

    // Build API message with full context
    const userMessageWithContext = `${systemContext}

Current document content:
\`\`\`latex
${editorValue}
\`\`\`

User request: ${userContent}

Instructions: You are an AI assistant for a LaTeX editor. Be concise. If suggesting changes, provide the complete modified LaTeX in a code block. Focus on actions and explanations, not lengthy code dumps.`;

    const currentSession = sessions.find((s) => s.id === currentSessionId);
    const apiMessages = [
      ...(currentSession?.messages || []).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: userMessageWithContext },
    ];

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch(`${API_BASE_URL}/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: currentSessionId,
          messages: apiMessages,
          model: selectedModel,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Request failed with status ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';
      let finalAssistantContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const jsonStr = line.slice(6);
            try {
              const event = JSON.parse(jsonStr);

              if (event.type === 'text') {
                // Handle text content from streaming
                finalAssistantContent += event.content;

                const blocks: ContentBlock[] = [
                  ...toolCalls.map(tc => ({ type: 'tool' as const, action: tc })),
                  { type: 'text' as const, content: finalAssistantContent },
                ];

                setSessions((prev) =>
                  prev.map((session) =>
                    session.id === currentSessionId
                      ? {
                          ...session,
                          messages: session.messages.map((msg) =>
                            msg.id === assistantMessageId
                              ? { ...msg, content: finalAssistantContent, blocks }
                              : msg
                          ),
                          updatedAt: Date.now(),
                        }
                      : session
                  )
                );
              } else if (event.type === 'tool_use_end') {
                // Handle completed tool use - extract LaTeX from edit_file tool
                if (event.name === 'edit_file' && event.input) {
                  const input = event.input as { file_path?: string; content?: string; description?: string };
                  if (input.content) {
                    // Store the suggested content for diff generation
                    // Pass the file_path from the tool call so compilation uses the correct file
                    const suggestedLatex = input.content;
                    const targetFilePath = input.file_path;
                    const diffResult = generateDiff(checkpointId, assistantMessageId, suggestedLatex, checkpointEditorState, targetFilePath);
                    if (diffResult) {
                      setSessions((prev) =>
                        prev.map((session) =>
                          session.id === currentSessionId
                            ? {
                                ...session,
                                messages: session.messages.map((msg) =>
                                  msg.id === assistantMessageId
                                    ? { ...msg, diffId: diffResult.id }
                                    : msg
                                ),
                              }
                            : session
                        )
                      );
                    }
                  }
                }
              } else if (event.type === 'error') {
                throw new Error(event.error);
              }
            } catch (parseError) {
              if (jsonStr.trim()) {
                console.warn('Failed to parse SSE event:', jsonStr);
              }
            }
          }
        }
      }

      // Generate title after streaming completes
      if (finalAssistantContent || userContent) {
        // Generate title asynchronously - use ONLY the first user message
        const currentSession = sessions.find((s) => s.id === currentSessionId);
        if (currentSession && currentSession.title === 'New Chat') {
          generateTitle(userContent).then(newTitle => {
            setSessions((prev) => {
              const session = prev.find((s) => s.id === currentSessionId);
              if (session && session.title === 'New Chat') {
                return prev.map((s) =>
                  s.id === currentSessionId
                    ? { ...s, title: newTitle }
                    : s
                );
              }
              return prev;
            });
          });
        }

        // Also check for LaTeX in text content as fallback (if no tool was used)
        const suggestedLatex = extractLatexFromMessage(finalAssistantContent);
        if (suggestedLatex) {
          // Only generate diff if we haven't already from tool_use_end
          setSessions((prev) => {
            const currentSession = prev.find((s) => s.id === currentSessionId);
            const assistantMsg = currentSession?.messages.find((m) => m.id === assistantMessageId);
            if (assistantMsg && !assistantMsg.diffId) {
              const diffResult = generateDiff(checkpointId, assistantMessageId, suggestedLatex, checkpointEditorState);
              if (diffResult) {
                return prev.map((session) =>
                  session.id === currentSessionId
                    ? {
                        ...session,
                        messages: session.messages.map((msg) =>
                          msg.id === assistantMessageId
                            ? { ...msg, diffId: diffResult.id }
                            : msg
                        ),
                      }
                    : session
                );
              }
            }
            return prev;
          });
        }
      }
    } catch (error: any) {
      if (error.name === 'AbortError') return;

      console.error('Chat error:', error);

      setSessions((prev) =>
        prev.map((session) =>
          session.id === currentSessionId
            ? {
                ...session,
                messages: session.messages.map((msg) =>
                  msg.id === assistantMessageId
                    ? {
                        ...msg,
                        content: `Error: ${error.message || 'Failed to get response'}`,
                        blocks: [{ type: 'text', content: `Error: ${error.message || 'Failed to get response'}` }],
                      }
                    : msg
                ),
              }
            : session
        )
      );
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  }, [inputValue, isStreaming, activeSessionId, sessions, editorValue, generateDiff, generateTitle, uploadedImages, mentions, buildContext, selectedModel]);

  const handleCreateNewSession = () => {
    const newSession: ChatSession = {
      id: nanoid(10),
      title: 'New Chat',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setSessions((prev) => [...prev, newSession]);
    setActiveSessionIds((prev) => [...prev, newSession.id]);
    setActiveSessionId(newSession.id);
  };

  const handleSwitchSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
  };

  const handleCloseSession = (sessionId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    if (activeSessionIds.length <= 1) return;

    if (sessionId === activeSessionId) {
      const remainingActiveIds = activeSessionIds.filter((id) => id !== sessionId);
      if (remainingActiveIds.length > 0) {
        setActiveSessionId(remainingActiveIds[remainingActiveIds.length - 1]);
      }
    }

    setActiveSessionIds((prev) => prev.filter((id) => id !== sessionId));
  };

  const handleRestorePastChat = (sessionId: string) => {
    if (!activeSessionIds.includes(sessionId)) {
      setActiveSessionIds((prev) => [...prev, sessionId]);
    }
    setActiveSessionId(sessionId);
    setShowHistoryDropdown(false);
  };

  const handleDeleteCurrentChat = () => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === activeSessionId
          ? { ...session, messages: [], title: 'New Chat', updatedAt: Date.now() }
          : session
      )
    );
    setShowOptionsDropdown(false);
  };

  const handleDeleteAllChats = () => {
    const newSession: ChatSession = {
      id: nanoid(10),
      title: 'New Chat',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setSessions([newSession]);
    setActiveSessionIds([newSession.id]);
    setActiveSessionId(newSession.id);
    setShowOptionsDropdown(false);
  };

  const formatRelativeTime = (timestamp: number): string => {
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return new Date(timestamp).toLocaleDateString();
  };

  // History pagination
  const historyItemsPerPage = 10;
  const totalHistoryPages = Math.ceil(pastSessions.length / historyItemsPerPage);
  const paginatedHistory = pastSessions.slice(
    historyPage * historyItemsPerPage,
    (historyPage + 1) * historyItemsPerPage
  );

  return (
    <div className="w-full flex flex-col bg-surface h-full">
      {/* Header */}
      <div className="h-11 px-3 border-b border-border flex items-center justify-between flex-shrink-0">
        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0">
          {activeSessions.map((session) => (
            <div key={session.id} className="flex items-center flex-shrink-0">
              <button
                onClick={() => handleSwitchSession(session.id)}
                className={`h-7 px-2.5 text-[11px] font-medium rounded-sharp transition-all whitespace-nowrap max-w-[120px] truncate ${
                  session.id === activeSessionId
                    ? 'bg-surface-muted text-text'
                    : 'text-text-muted hover:text-text hover:bg-surface-muted'
                }`}
                title={session.title}
              >
                {session.title.length > 16 ? session.title.substring(0, 16) + '...' : session.title}
              </button>
              {activeSessions.length > 1 && (
                <button
                  onClick={(e) => handleCloseSession(session.id, e)}
                  className="p-0.5 ml-0.5 text-text-subtle hover:text-text hover:bg-surface-muted rounded-xs transition-all"
                >
                  <XIcon className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-0.5 flex-shrink-0 ml-2">
          <button
            onClick={handleCreateNewSession}
            className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-sharp transition-all"
            title="New chat"
          >
            <PlusIcon className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>

          {/* History dropdown */}
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowHistoryDropdown(!showHistoryDropdown);
                setHistoryPage(0);
              }}
              className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-sharp transition-all"
              title="History"
            >
              <ClockIcon className="w-[15px] h-[15px]" strokeWidth={1.5} />
            </button>

            {showHistoryDropdown && (
              <div className="absolute right-0 top-full mt-1 w-64 bg-surface border border-border rounded-sharp shadow-elevated z-50 overflow-hidden">
                <div className="px-3 py-2 border-b border-border">
                  <span className="text-2xs font-medium text-text-muted uppercase tracking-wider">History</span>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {paginatedHistory.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-text-subtle text-center">No chats</div>
                  ) : (
                    paginatedHistory.map((session) => (
                      <button
                        key={session.id}
                        onClick={() => handleRestorePastChat(session.id)}
                        className="w-full px-3 py-2 text-left hover:bg-surface-muted transition-colors flex items-center justify-between border-b border-border last:border-b-0"
                      >
                        <div className="flex-1 min-w-0 mr-2">
                          <div className="text-xs text-text truncate">{session.title}</div>
                          <div className="text-2xs text-text-subtle">{session.messages.length} messages</div>
                        </div>
                        <span className="text-2xs text-text-subtle flex-shrink-0">
                          {formatRelativeTime(session.updatedAt)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
                {totalHistoryPages > 1 && (
                  <div className="px-3 py-2 border-t border-border flex items-center justify-between">
                    <button
                      onClick={() => setHistoryPage(p => Math.max(0, p - 1))}
                      disabled={historyPage === 0}
                      className="text-2xs text-accent disabled:text-text-subtle disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    <span className="text-2xs text-text-subtle">
                      {historyPage + 1} / {totalHistoryPages}
                    </span>
                    <button
                      onClick={() => setHistoryPage(p => Math.min(totalHistoryPages - 1, p + 1))}
                      disabled={historyPage >= totalHistoryPages - 1}
                      className="text-2xs text-accent disabled:text-text-subtle disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Options dropdown */}
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setShowOptionsDropdown(!showOptionsDropdown);
              }}
              className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-sharp transition-all"
              title="Options"
            >
              <svg className="w-[15px] h-[15px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
              </svg>
            </button>

            {showOptionsDropdown && (
              <div className="absolute right-0 top-full mt-1 w-44 bg-surface border border-border rounded-sharp shadow-elevated z-50 py-1">
                <button
                  onClick={handleDeleteCurrentChat}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-text hover:bg-surface-muted transition-colors"
                >
                  <XIcon className="w-3.5 h-3.5 text-text-muted" />
                  Delete current chat
                </button>
                <button
                  onClick={handleDeleteAllChats}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-danger hover:bg-danger-surface transition-colors"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                  Delete all chats
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content area */}
      {isNewChat ? (
        /* New chat layout - input at top, recent at bottom */
        <div className="flex-1 flex flex-col min-h-0">
          {/* Input at top */}
          <ChatInput
            inputValue={inputValue}
            onInputChange={handleInputChange}
            onSend={handleSend}
            isStreaming={isStreaming}
            selectedModel={selectedModel}
            onModelChange={setSelectedModel}
            uploadedImages={uploadedImages}
            onImageUpload={handleImageUpload}
            onRemoveImage={removeImage}
            showMentionDropdown={showMentionDropdown}
            mentionQuery={mentionQuery}
            mentionPosition={mentionPosition}
            projectFiles={projectFiles}
            documentSections={documentSections}
            onMentionSelect={handleMentionSelect}
            onCloseMentionDropdown={() => setShowMentionDropdown(false)}
            inputRef={inputRef as React.RefObject<HTMLTextAreaElement>}
            fileInputRef={fileInputRef as React.RefObject<HTMLInputElement>}
            isNewChat={true}
          />

          {/* Empty state in middle */}
          <div className="flex-1 flex flex-col items-center justify-center px-4">
            <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center mb-3">
              <SparklesIcon className="w-5 h-5 text-accent" />
            </div>
            <h3 className="text-base font-medium text-text mb-2">AI Assistant</h3>
            <p className="text-sm text-text-muted text-center max-w-[200px]">
              Ask questions, edit your document, or get writing suggestions.
            </p>
          </div>

          {/* Recent chats at bottom */}
          <RecentChats
            sessions={pastSessions.filter(s => s.messages.length > 0)}
            onSelect={handleRestorePastChat}
            onViewAll={() => {
              setShowHistoryDropdown(true);
              setHistoryPage(0);
            }}
          />
        </div>
      ) : (
        /* Active chat layout - messages with input at bottom */
        <>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="px-3 py-3 flex flex-col gap-3">
              {messages.map((message) => {
                const messageDiff = message.role === 'assistant' ? (diffs.get(message.id) || null) : null;

                return (
                  <div key={message.id}>
                    {message.role === 'user' ? (
                      <UserMessage message={message} />
                    ) : (
                      <AssistantMessage
                        message={message}
                        diff={messageDiff}
                        onFileClick={handleFileClick}
                        onAcceptDiff={() => {
                          if (messageDiff) {
                            setEditorValue(messageDiff.suggestedContent);
                            setSessions((prev) =>
                              prev.map((session) =>
                                session.id === activeSessionId
                                  ? {
                                      ...session,
                                      messages: session.messages.map((msg) =>
                                        msg.id === message.id
                                          ? { ...msg, state: 'accepted' as MessageState }
                                          : msg
                                      ),
                                    }
                                  : session
                              )
                            );
                            // Remove from pending changes context
                            pendingChangesContext?.removeChange(messageDiff.id);
                          }
                        }}
                        onRejectDiff={() => {
                          if (messageDiff) {
                            const checkpoint = checkpoints.get(messageDiff.checkpointId);
                            if (checkpoint) {
                              setEditorValue(checkpoint.editorState);
                              setSessions((prev) =>
                                prev.map((session) =>
                                  session.id === activeSessionId
                                    ? {
                                        ...session,
                                        messages: session.messages.map((msg) =>
                                          msg.id === message.id
                                            ? { ...msg, state: 'rejected' as MessageState }
                                            : msg
                                        ),
                                      }
                                    : session
                                )
                              );
                            }
                            // Remove from pending changes context
                            pendingChangesContext?.removeChange(messageDiff.id);
                          }
                        }}
                      />
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Pending changes bar above input */}
          <PendingChangesBar
            changes={pendingChangesContext.changes}
            totalFiles={pendingChangesContext.totalFiles}
            totalAdded={pendingChangesContext.totalAdded}
            totalRemoved={pendingChangesContext.totalRemoved}
            isExpanded={pendingChangesContext.isExpanded}
            onToggleExpand={pendingChangesContext.toggleExpanded}
            onAcceptFile={(id) => {
              // Accept triggers subscriptions which update message state and editor
              pendingChangesContext.acceptChange(id);
            }}
            onRejectFile={(id) => {
              // Reject triggers subscriptions which update message state
              pendingChangesContext.rejectChange(id);
            }}
            onAcceptAll={() => {
              // Accept all triggers subscriptions for each change
              pendingChangesContext.acceptAll();
            }}
            onRejectAll={() => {
              // Reject all triggers subscriptions for each change
              pendingChangesContext.rejectAll();
            }}
            onViewDiff={(change) => {
              // Find the message with this diff and scroll to it
              console.log('View diff for:', change.fileName);
            }}
          />

          {/* Input at bottom for active chats */}
          <ChatInput
            inputValue={inputValue}
            onInputChange={handleInputChange}
            onSend={handleSend}
            isStreaming={isStreaming}
            selectedModel={selectedModel}
            onModelChange={setSelectedModel}
            uploadedImages={uploadedImages}
            onImageUpload={handleImageUpload}
            onRemoveImage={removeImage}
            showMentionDropdown={showMentionDropdown}
            mentionQuery={mentionQuery}
            mentionPosition={mentionPosition}
            projectFiles={projectFiles}
            documentSections={documentSections}
            onMentionSelect={handleMentionSelect}
            onCloseMentionDropdown={() => setShowMentionDropdown(false)}
            inputRef={inputRef as React.RefObject<HTMLTextAreaElement>}
            fileInputRef={fileInputRef as React.RefObject<HTMLInputElement>}
          />
        </>
      )}
    </div>
  );
});

AiChatPanel.displayName = 'AiChatPanel';

export default AiChatPanel;
