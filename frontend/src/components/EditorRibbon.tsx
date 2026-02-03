/**
 * EditorRibbon.tsx
 * 
 * Refined formatting toolbar with precise spacing and visual hierarchy.
 * Precision Studio aesthetic - calm, functional, intentionally minimal.
 */

import {
  Undo2,
  Redo2,
  Type,
  Bold,
  Italic,
  List,
  ListOrdered,
  FunctionSquare,
  Omega,
  Search,
  Settings2,
  ChevronDown,
} from 'lucide-react';
import { useState } from 'react';

interface EditorRibbonProps {
  onUndo: () => void;
  onRedo: () => void;
  onTextStyleChange: (style: string) => void;
  onBold: () => void;
  onItalic: () => void;
  onBulletList: () => void;
  onNumberedList: () => void;
  onInsertEquation: () => void;
  onInsertSymbol: () => void;
  onSettings: () => void;
  onFindReplace: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  currentTextStyle?: string;
  disabled?: boolean; // New prop to disable all buttons
}

const TEXT_STYLES = [
  { value: 'normal', label: 'Normal Text' },
  { value: 'section', label: 'Section' },
  { value: 'subsection', label: 'Subsection' },
  { value: 'subsubsection', label: 'Subsubsection' },
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'subparagraph', label: 'Subparagraph' },
];

export default function EditorRibbon({
  onUndo,
  onRedo,
  onTextStyleChange,
  onBold,
  onItalic,
  onBulletList,
  onNumberedList,
  onInsertEquation,
  onInsertSymbol,
  onSettings,
  onFindReplace,
  canUndo = true,
  canRedo = true,
  currentTextStyle = 'normal',
  disabled = false,
}: EditorRibbonProps) {
  const [isStyleDropdownOpen, setIsStyleDropdownOpen] = useState(false);
  
  const currentStyleLabel = TEXT_STYLES.find(s => s.value === currentTextStyle)?.label || 'Normal Text';

  return (
    <div className="h-11 px-3 flex items-center justify-between gap-3 border-b border-border bg-surface flex-shrink-0">
      {/* Left side controls */}
      <div className="flex items-center gap-3">
        {/* History controls - subtle, paired */}
        <div className="flex items-center gap-1">
          <button
            onClick={onUndo}
            disabled={!canUndo || disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              canUndo && !disabled
                ? 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
                : 'text-text-subtle cursor-not-allowed opacity-30'
            }`}
            title="Undo (⌘Z)"
          >
            <Undo2 className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo || disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              canRedo && !disabled
                ? 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
                : 'text-text-subtle cursor-not-allowed opacity-30'
            }`}
            title="Redo (⇧⌘Z)"
          >
            <Redo2 className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
        </div>

        {/* Refined divider */}
        <div className="w-px h-4 bg-border" />

        {/* Text style selector - custom styled for consistency */}
        <div className="relative">
          <button
            onClick={() => !disabled && setIsStyleDropdownOpen(!isStyleDropdownOpen)}
            disabled={disabled}
            className={`h-7 px-2.5 flex items-center gap-2 bg-surface border border-border rounded-xs text-[11px] text-text min-w-[110px] justify-between transition-all duration-100 ${
              disabled
                ? 'opacity-30 cursor-not-allowed'
                : 'hover:bg-surface-muted hover:border-border-strong focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 active:scale-[0.98]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Type className="w-3 h-3 text-text-muted" strokeWidth={1.5} />
              <span className="font-medium">{currentStyleLabel}</span>
            </div>
            <ChevronDown className={`w-3 h-3 text-text-subtle transition-transform duration-200 ${isStyleDropdownOpen ? 'rotate-180' : ''}`} strokeWidth={1.5} />
          </button>
          
          {isStyleDropdownOpen && !disabled && (
            <>
              {/* Backdrop */}
              <div 
                className="fixed inset-0 z-10" 
                onClick={() => setIsStyleDropdownOpen(false)}
              />
              {/* Dropdown */}
              <div className="absolute top-full left-0 mt-1 w-[160px] bg-surface-elevated border border-border rounded-sharp shadow-medium z-20 py-1 overflow-hidden">
                {TEXT_STYLES.map((style) => (
                  <button
                    key={style.value}
                    onClick={() => {
                      onTextStyleChange(style.value);
                      setIsStyleDropdownOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-[11px] font-medium transition-colors duration-75 ${
                      currentTextStyle === style.value
                        ? 'bg-accent-surface text-accent'
                        : 'text-text hover:bg-surface-muted'
                    }`}
                  >
                    {style.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Divider */}
        <div className="w-px h-4 bg-border" />

        {/* Text formatting */}
        <div className="flex items-center gap-1">
          <button
            onClick={onBold}
            disabled={disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              disabled
                ? 'text-text-subtle cursor-not-allowed opacity-30'
                : 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
            }`}
            title="Bold (⌘B)"
          >
            <Bold className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
          <button
            onClick={onItalic}
            disabled={disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              disabled
                ? 'text-text-subtle cursor-not-allowed opacity-30'
                : 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
            }`}
            title="Italic (⌘I)"
          >
            <Italic className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
        </div>

        {/* Divider */}
        <div className="w-px h-4 bg-border" />

        {/* Lists */}
        <div className="flex items-center gap-1">
          <button
            onClick={onBulletList}
            disabled={disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              disabled
                ? 'text-text-subtle cursor-not-allowed opacity-30'
                : 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
            }`}
            title="Bullet List"
          >
            <List className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
          <button
            onClick={onNumberedList}
            disabled={disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              disabled
                ? 'text-text-subtle cursor-not-allowed opacity-30'
                : 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
            }`}
            title="Numbered List"
          >
            <ListOrdered className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
        </div>

        {/* Divider */}
        <div className="w-px h-4 bg-border" />

        {/* LaTeX specific tools */}
        <div className="flex items-center gap-1">
          <button
            onClick={onInsertEquation}
            disabled={disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              disabled
                ? 'text-text-subtle cursor-not-allowed opacity-30'
                : 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
            }`}
            title="Insert Equation"
          >
            <FunctionSquare className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
          <button
            onClick={onInsertSymbol}
            disabled={disabled}
            className={`p-1.5 rounded-xs transition-all duration-100 ${
              disabled
                ? 'text-text-subtle cursor-not-allowed opacity-30'
                : 'text-text-muted hover:text-text hover:bg-surface-muted active:scale-95'
            }`}
            title="Insert Symbol"
          >
            <Omega className="w-[15px] h-[15px]" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Right side utilities - intentionally separated */}
      <div className="flex items-center gap-1">
        <button
          onClick={onFindReplace}
          className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-xs transition-all duration-100 active:scale-95"
          title="Find & Replace (⌘F)"
        >
          <Search className="w-[15px] h-[15px]" strokeWidth={1.5} />
        </button>
        <button
          onClick={onSettings}
          className="p-1.5 text-text-muted hover:text-text hover:bg-surface-muted rounded-xs transition-all duration-100 active:scale-95"
          title="Editor Settings"
        >
          <Settings2 className="w-[15px] h-[15px]" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
