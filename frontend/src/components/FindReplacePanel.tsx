/**
 * FindReplacePanel.tsx
 *
 * Find and replace panel for searching text in open files.
 * Precision Studio aesthetic - clean, functional, Figma-inspired.
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  Search as SearchIcon,
  X as XIcon,
  ChevronDown as ChevronDownIcon,
  ChevronRight as ChevronRightIcon,
  ChevronUp as ChevronUpIcon,
  FileText as FileTextIcon,
  AlertCircle as AlertIcon,
} from 'lucide-react';

export interface SearchResult {
  fileId: string;
  fileName: string;
  lineNumber: number;
  lineText: string;
  matchStart: number;
  matchEnd: number;
  matchText: string;
}

interface FindReplacePanelProps {
  files: Array<{
    id: string;
    name: string;
    content: string;
  }>;
  currentFileId?: string;
  onClose: () => void;
  onResultClick: (fileId: string, lineNumber: number) => void;
  onReplace?: (fileId: string, lineNumber: number, newText: string) => void;
  onReplaceAll?: (replacements: Array<{ fileId: string; lineNumber: number; newText: string }>) => void;
}

function FindReplacePanel({
  files,
  currentFileId,
  onClose,
  onResultClick,
  onReplace,
  onReplaceAll,
}: FindReplacePanelProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [searchInCurrentFile, setSearchInCurrentFile] = useState(false);
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [regexError, setRegexError] = useState<string | null>(null);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Limits to prevent runaway searches
  const MAX_MATCHES_PER_LINE = 100;
  const MAX_TOTAL_MATCHES = 10000;

  // Search and get results
  const searchResults = useMemo<SearchResult[]>(() => {
    if (!searchTerm) {
      setRegexError(null);
      return [];
    }

    const results: SearchResult[] = [];
    const filesToSearch = searchInCurrentFile && currentFileId
      ? files.filter(f => f.id === currentFileId)
      : files;

    // Build pattern once, outside the loop
    let pattern: RegExp;
    try {
      if (useRegex) {
        pattern = new RegExp(searchTerm, matchCase ? 'g' : 'gi');
      } else {
        const escapedTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const wordBoundary = wholeWord ? '\\b' : '';
        pattern = new RegExp(
          `${wordBoundary}${escapedTerm}${wordBoundary}`,
          matchCase ? 'g' : 'gi'
        );
      }

      // Test if pattern can match empty string (dangerous for infinite loops)
      if (useRegex && pattern.test('')) {
        setRegexError('Pattern matches empty string');
        return [];
      }

      setRegexError(null);
    } catch (e) {
      setRegexError(e instanceof Error ? e.message : 'Invalid regex');
      return [];
    }

    fileLoop:
    for (const file of filesToSearch) {
      const lines = file.content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];

        // Reset lastIndex for each line
        pattern.lastIndex = 0;

        let match;
        let matchCount = 0;

        while ((match = pattern.exec(lineText)) !== null) {
          // Protection against empty matches causing infinite loops
          if (match[0].length === 0) {
            pattern.lastIndex++;
            continue;
          }

          results.push({
            fileId: file.id,
            fileName: file.name,
            lineNumber: i + 1,
            lineText: lineText,
            matchStart: match.index,
            matchEnd: match.index + match[0].length,
            matchText: match[0],
          });

          matchCount++;

          // Safety limits
          if (matchCount >= MAX_MATCHES_PER_LINE) break;
          if (results.length >= MAX_TOTAL_MATCHES) break fileLoop;
        }
      }
    }

    return results;
  }, [searchTerm, files, matchCase, wholeWord, useRegex, searchInCurrentFile, currentFileId]);

  // Group results by file
  const resultsByFile = useMemo(() => {
    const grouped = new Map<string, SearchResult[]>();

    for (const result of searchResults) {
      const existing = grouped.get(result.fileId) || [];
      existing.push(result);
      grouped.set(result.fileId, existing);
    }

    return grouped;
  }, [searchResults]);

  // Auto-expand files and reset match index when search results change
  useEffect(() => {
    if (searchResults.length > 0) {
      setExpandedFiles(new Set(Array.from(resultsByFile.keys())));
    }
    setCurrentMatchIndex(0);
  }, [searchResults.length, resultsByFile]);

  const toggleFileExpanded = useCallback((fileId: string) => {
    setExpandedFiles(prev => {
      const newSet = new Set(prev);
      if (newSet.has(fileId)) {
        newSet.delete(fileId);
      } else {
        newSet.add(fileId);
      }
      return newSet;
    });
  }, []);

  const goToNextMatch = useCallback(() => {
    if (searchResults.length === 0) return;
    const nextIndex = (currentMatchIndex + 1) % searchResults.length;
    setCurrentMatchIndex(nextIndex);
    const result = searchResults[nextIndex];
    onResultClick(result.fileId, result.lineNumber);
  }, [searchResults, currentMatchIndex, onResultClick]);

  const goToPrevMatch = useCallback(() => {
    if (searchResults.length === 0) return;
    const prevIndex = (currentMatchIndex - 1 + searchResults.length) % searchResults.length;
    setCurrentMatchIndex(prevIndex);
    const result = searchResults[prevIndex];
    onResultClick(result.fileId, result.lineNumber);
  }, [searchResults, currentMatchIndex, onResultClick]);

  const handleReplaceCurrent = useCallback(() => {
    if (!onReplace || searchResults.length === 0) return;

    const result = searchResults[currentMatchIndex];
    const newText = result.lineText.substring(0, result.matchStart) +
                   replaceTerm +
                   result.lineText.substring(result.matchEnd);

    onReplace(result.fileId, result.lineNumber, newText);
    // Index will auto-adjust as results update, or move to next if at end
  }, [searchResults, currentMatchIndex, replaceTerm, onReplace]);

  const handleReplaceAll = useCallback(() => {
    if (!onReplaceAll) return;

    // Group results by file and line, then process matches right-to-left
    // so that earlier replacements don't affect later match positions
    const byFileLine = new Map<string, SearchResult[]>();

    for (const result of searchResults) {
      const key = `${result.fileId}:${result.lineNumber}`;
      const existing = byFileLine.get(key) || [];
      existing.push(result);
      byFileLine.set(key, existing);
    }

    const replacements: Array<{ fileId: string; lineNumber: number; newText: string }> = [];

    for (const results of byFileLine.values()) {
      // Sort by matchStart descending (right to left)
      const sorted = [...results].sort((a, b) => b.matchStart - a.matchStart);

      let lineText = sorted[0].lineText;
      for (const result of sorted) {
        lineText = lineText.substring(0, result.matchStart) +
                   replaceTerm +
                   lineText.substring(result.matchEnd);
      }

      replacements.push({
        fileId: sorted[0].fileId,
        lineNumber: sorted[0].lineNumber,
        newText: lineText,
      });
    }

    onReplaceAll(replacements);
  }, [searchResults, replaceTerm, onReplaceAll]);

  const highlightMatch = useCallback((result: SearchResult) => {
    const before = result.lineText.substring(0, result.matchStart);
    const match = result.lineText.substring(result.matchStart, result.matchEnd);
    const after = result.lineText.substring(result.matchEnd);

    return (
      <>
        <span className="text-text-muted">{before}</span>
        <span className="bg-accent/20 text-accent px-0.5 rounded-sm font-medium">{match}</span>
        <span className="text-text-muted">{after}</span>
      </>
    );
  }, []);

  const totalResults = searchResults.length;
  const fileCount = resultsByFile.size;

  // Custom toggle switch component
  const Toggle = ({
    checked,
    onChange,
    label,
  }: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
  }) => (
    <button
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 text-xs text-text-muted hover:text-text transition-colors duration-100 select-none"
      role="switch"
      aria-checked={checked}
    >
      <div
        className={`
          relative w-7 h-4 rounded-full transition-colors duration-150 flex-shrink-0
          ${checked ? 'bg-accent' : 'bg-surface-muted border border-border'}
        `}
      >
        <div
          className={`
            absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow-sm
            transition-transform duration-150 ease-out
            ${checked ? 'translate-x-3' : 'translate-x-0'}
          `}
        />
      </div>
      <span>{label}</span>
    </button>
  );

  // Toggle button for search options
  const OptionToggle = ({
    active,
    onClick,
    title,
    children,
  }: {
    active: boolean;
    onClick: () => void;
    title: string;
    children: React.ReactNode;
  }) => (
    <button
      onClick={onClick}
      title={title}
      className={`
        h-7 w-7 flex items-center justify-center text-xs font-mono font-medium rounded-md transition-all duration-100
        ${active
          ? 'bg-accent text-white shadow-sm'
          : 'text-text-muted hover:text-text hover:bg-surface-muted border border-transparent hover:border-border'
        }
      `}
    >
      {children}
    </button>
  );

  return (
    <div className="h-full flex flex-col bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between h-11 px-3 border-b border-border">
        <div className="flex items-center gap-2">
          <SearchIcon className="w-4 h-4 text-text-muted" strokeWidth={1.5} />
          <span className="text-sm font-medium text-text">Search</span>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 -mr-1 hover:bg-surface-muted rounded-md transition-colors duration-100 text-text-muted hover:text-text"
          title="Close"
        >
          <XIcon className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Search Controls */}
      <div className="p-3 space-y-3 border-b border-border">
        {/* Search Input with inline options */}
        <div className="space-y-2">
          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Find in files..."
              className="w-full h-9 pl-3 pr-24 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent focus:shadow-focus text-text placeholder:text-text-subtle transition-all duration-100"
              autoFocus
            />
            {/* Inline search options */}
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
              <OptionToggle active={matchCase} onClick={() => setMatchCase(!matchCase)} title="Match Case">
                Aa
              </OptionToggle>
              <OptionToggle active={wholeWord} onClick={() => setWholeWord(!wholeWord)} title="Match Whole Word">
                <span className="underline">Ab</span>
              </OptionToggle>
              <OptionToggle active={useRegex} onClick={() => setUseRegex(!useRegex)} title="Use Regular Expression">
                .*
              </OptionToggle>
            </div>
          </div>

          {/* Replace Input */}
          {showReplace && (
            <input
              type="text"
              value={replaceTerm}
              onChange={(e) => setReplaceTerm(e.target.value)}
              placeholder="Replace with..."
              className="w-full h-9 px-3 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent focus:shadow-focus text-text placeholder:text-text-subtle transition-all duration-100"
            />
          )}
        </div>

        {/* Options row */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowReplace(!showReplace)}
            className={`
              h-7 px-2.5 text-xs font-medium rounded-md transition-all duration-100
              ${showReplace
                ? 'bg-surface-muted text-text'
                : 'text-text-muted hover:text-text hover:bg-surface-muted'
              }
            `}
          >
            Replace
          </button>

          {currentFileId && (
            <Toggle
              checked={searchInCurrentFile}
              onChange={setSearchInCurrentFile}
              label="Current file only"
            />
          )}
        </div>

        {/* Replace controls - one by one */}
        {showReplace && totalResults > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleReplaceCurrent}
              disabled={!onReplace}
              className="flex-1 h-8 text-xs font-medium bg-surface-muted hover:bg-border text-text rounded-md transition-colors duration-100 disabled:opacity-50"
            >
              Replace
            </button>
            <button
              onClick={handleReplaceAll}
              disabled={!onReplaceAll}
              className="flex-1 h-8 text-xs font-medium bg-surface-muted hover:bg-border text-text rounded-md transition-colors duration-100 disabled:opacity-50"
            >
              Replace All
            </button>
          </div>
        )}
      </div>

      {/* Regex Error */}
      {regexError && useRegex && (
        <div className="px-3 py-2 flex items-center gap-2 text-xs border-b border-danger/20 bg-danger-surface text-danger">
          <AlertIcon className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
          <span className="truncate">{regexError}</span>
        </div>
      )}

      {/* Results Summary with Navigation */}
      {searchTerm && !regexError && (
        <div className="h-9 px-3 flex items-center justify-between text-xs border-b border-border bg-surface-muted/50">
          {totalResults === 0 ? (
            <span className="text-text-muted">No results found</span>
          ) : (
            <>
              <span className="text-text-muted">
                <span className="text-text font-medium">{currentMatchIndex + 1}</span>
                {' of '}
                <span className="text-text font-medium">{totalResults}</span>
                {' in '}
                <span className="text-text font-medium">{fileCount}</span>
                {' file' + (fileCount === 1 ? '' : 's')}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  onClick={goToPrevMatch}
                  className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:text-text hover:bg-surface-muted transition-colors duration-100"
                  title="Previous match"
                >
                  <ChevronUpIcon className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <button
                  onClick={goToNextMatch}
                  className="h-6 w-6 flex items-center justify-center rounded text-text-muted hover:text-text hover:bg-surface-muted transition-colors duration-100"
                  title="Next match"
                >
                  <ChevronDownIcon className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Results List */}
      <div className="flex-1 overflow-auto">
        {Array.from(resultsByFile.entries()).map(([fileId, fileResults]) => {
          const isExpanded = expandedFiles.has(fileId);
          const fileName = fileResults[0]?.fileName || 'Untitled';

          return (
            <div key={fileId}>
              {/* File header */}
              <button
                onClick={() => toggleFileExpanded(fileId)}
                className="w-full flex items-center gap-2 h-9 px-3 hover:bg-surface-muted transition-colors duration-75 text-left border-b border-border"
              >
                <span className="text-text-muted flex-shrink-0">
                  {isExpanded ? (
                    <ChevronDownIcon className="w-4 h-4" strokeWidth={1.5} />
                  ) : (
                    <ChevronRightIcon className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </span>
                <FileTextIcon className="w-4 h-4 text-text-muted flex-shrink-0" strokeWidth={1.5} />
                <span className="text-sm text-text truncate flex-1">
                  {fileName}
                </span>
                <span className="text-xs text-text-muted bg-surface-muted px-2 py-0.5 rounded-full font-medium">
                  {fileResults.length}
                </span>
              </button>

              {/* File results */}
              {isExpanded && (
                <div className="border-b border-border">
                  {fileResults.map((result) => {
                    const globalIndex = searchResults.indexOf(result);
                    const isCurrentMatch = globalIndex === currentMatchIndex;

                    return (
                      <button
                        key={`${result.fileId}-${result.lineNumber}-${globalIndex}`}
                        onClick={() => {
                          setCurrentMatchIndex(globalIndex);
                          onResultClick(result.fileId, result.lineNumber);
                        }}
                        className={`
                          w-full flex items-start gap-3 px-3 py-2 text-left transition-colors duration-75
                          ${isCurrentMatch
                            ? 'bg-accent/10 border-l-2 border-l-accent'
                            : 'hover:bg-surface-muted border-l-2 border-l-transparent'
                          }
                        `}
                      >
                        <span className="text-2xs text-text-subtle font-mono w-6 text-right pt-0.5 flex-shrink-0 tabular-nums">
                          {result.lineNumber}
                        </span>
                        <span className="text-xs font-mono leading-relaxed truncate flex-1">
                          {highlightMatch(result)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Empty state */}
        {!searchTerm && (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <div className="w-12 h-12 rounded-full bg-surface-muted flex items-center justify-center mb-4">
              <SearchIcon className="w-6 h-6 text-text-subtle" strokeWidth={1.5} />
            </div>
            <p className="text-sm text-text-muted font-medium">Search your files</p>
            <p className="text-xs text-text-subtle mt-1">Type to find text across all open files</p>
          </div>
        )}

        {/* No results state */}
        {searchTerm && totalResults === 0 && !regexError && (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <div className="w-12 h-12 rounded-full bg-surface-muted flex items-center justify-center mb-4">
              <SearchIcon className="w-6 h-6 text-text-subtle" strokeWidth={1.5} />
            </div>
            <p className="text-sm text-text-muted font-medium">No matches found</p>
            <p className="text-xs text-text-subtle mt-1">Try a different search term or check your options</p>
          </div>
        )}

        {/* Regex error state */}
        {regexError && useRegex && (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <div className="w-12 h-12 rounded-full bg-danger-surface flex items-center justify-center mb-4">
              <AlertIcon className="w-6 h-6 text-danger" strokeWidth={1.5} />
            </div>
            <p className="text-sm text-text-muted font-medium">Invalid pattern</p>
            <p className="text-xs text-text-subtle mt-1">{regexError}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default FindReplacePanel;
