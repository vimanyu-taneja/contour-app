/**
 * HelpModal.tsx
 *
 * Help modal with keyboard shortcuts and documentation.
 * Precision Studio aesthetic - clean, informative.
 */

interface HelpModalProps {
  // Props can be added as needed
}

function HelpModal({}: HelpModalProps) {
  const shortcuts = [
    { key: '⌘K', description: 'Inline edit' },
    { key: '⌘S', description: 'Compile LaTeX' },
    { key: '⌘B', description: 'Toggle files panel' },
    { key: '⌘⇧P', description: 'Toggle assistant' },
    { key: 'Esc', description: 'Close modal' },
  ];

  return (
    <div className="p-5 space-y-5">
      {/* Keyboard Shortcuts */}
      <div>
        <h3 className="text-2xs font-medium text-text-subtle uppercase tracking-wider mb-3">
          Keyboard Shortcuts
        </h3>
        <div className="space-y-0.5">
          {shortcuts.map((shortcut, index) => (
            <div
              key={index}
              className="flex items-center justify-between h-8 px-2 -mx-2 rounded-xs hover:bg-surface-muted transition-colors duration-75"
            >
              <span className="text-sm text-text">{shortcut.description}</span>
              <kbd className="min-w-[2rem] px-1.5 py-0.5 text-xs font-mono text-text-muted bg-surface-muted border border-border rounded-xs text-center">
                {shortcut.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>

      {/* About */}
      <div>
        <h3 className="text-2xs font-medium text-text-subtle uppercase tracking-wider mb-3">
          About
        </h3>
        <p className="text-sm text-text-muted leading-relaxed">
          Contour is a modern LaTeX editor with real-time preview, AI assistance, and a clean interface.
        </p>
      </div>

      {/* Documentation */}
      <div>
        <h3 className="text-2xs font-medium text-text-subtle uppercase tracking-wider mb-3">
          Resources
        </h3>
        <div className="space-y-1">
          <a
            href="#"
            className="block text-sm text-accent hover:text-accent-strong transition-colors duration-100"
          >
            Documentation
          </a>
          <a
            href="#"
            className="block text-sm text-accent hover:text-accent-strong transition-colors duration-100"
          >
            GitHub Repository
          </a>
          <a
            href="#"
            className="block text-sm text-accent hover:text-accent-strong transition-colors duration-100"
          >
            Report an Issue
          </a>
        </div>
      </div>
    </div>
  );
}

export default HelpModal;
