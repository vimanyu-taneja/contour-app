/**
 * SettingsPanel.tsx
 *
 * Settings panel with sections for Editor, Compiler, and Appearance.
 * Precision Studio aesthetic - clean sections, refined controls.
 */

import { Moon, Sun, Monitor } from 'lucide-react';

interface SettingsPanelProps {
  theme: 'light' | 'dark' | 'system';
  onThemeChange: (theme: 'light' | 'dark' | 'system') => void;
}

function SettingsPanel({ theme, onThemeChange }: SettingsPanelProps) {
  return (
    <div className="flex flex-col h-full">
      {/* Content */}
      <div className="flex-1 overflow-auto">
        {/* Editor Section */}
        <div className="border-b border-border">
          <div className="px-4 py-4">
            <h3 className="text-2xs font-medium text-text-subtle uppercase tracking-wider mb-3">
              Editor
            </h3>
            <div className="text-sm text-text-muted">
              Coming soon
            </div>
          </div>
        </div>

        {/* Compiler Section */}
        <div className="border-b border-border">
          <div className="px-4 py-4">
            <h3 className="text-2xs font-medium text-text-subtle uppercase tracking-wider mb-3">
              Compiler
            </h3>
            <div className="text-sm text-text-muted">
              Coming soon
            </div>
          </div>
        </div>

        {/* Appearance Section */}
        <div className="border-b border-border">
          <div className="px-4 py-4">
            <h3 className="text-2xs font-medium text-text-subtle uppercase tracking-wider mb-3">
              Appearance
            </h3>

            {/* Theme Selection */}
            <div className="space-y-3">
              <label className="text-sm font-medium text-text block">
                Theme
              </label>

              <div className="flex gap-2">
                {/* Light Theme */}
                <button
                  onClick={() => onThemeChange('light')}
                  className={`
                    flex-1 flex flex-col items-center gap-2 p-3 rounded-sharp border transition-all duration-100
                    ${theme === 'light'
                      ? 'border-accent bg-accent-surface text-accent'
                      : 'border-border text-text-muted hover:border-border-strong hover:bg-surface-muted hover:text-text'
                    }
                  `}
                  aria-label="Light theme"
                >
                  <Sun className="w-4 h-4" strokeWidth={1.5} />
                  <span className="text-xs font-medium">Light</span>
                </button>

                {/* Dark Theme */}
                <button
                  onClick={() => onThemeChange('dark')}
                  className={`
                    flex-1 flex flex-col items-center gap-2 p-3 rounded-sharp border transition-all duration-100
                    ${theme === 'dark'
                      ? 'border-accent bg-accent-surface text-accent'
                      : 'border-border text-text-muted hover:border-border-strong hover:bg-surface-muted hover:text-text'
                    }
                  `}
                  aria-label="Dark theme"
                >
                  <Moon className="w-4 h-4" strokeWidth={1.5} />
                  <span className="text-xs font-medium">Dark</span>
                </button>

                {/* System Theme */}
                <button
                  onClick={() => onThemeChange('system')}
                  className={`
                    flex-1 flex flex-col items-center gap-2 p-3 rounded-sharp border transition-all duration-100
                    ${theme === 'system'
                      ? 'border-accent bg-accent-surface text-accent'
                      : 'border-border text-text-muted hover:border-border-strong hover:bg-surface-muted hover:text-text'
                    }
                  `}
                  aria-label="System theme"
                >
                  <Monitor className="w-4 h-4" strokeWidth={1.5} />
                  <span className="text-xs font-medium">System</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsPanel;
