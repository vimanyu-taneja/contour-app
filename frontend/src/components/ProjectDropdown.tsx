/**
 * ProjectDropdown.tsx
 * 
 * Dropdown menu for project actions in the editor header
 */

import { useState, useRef, useEffect } from 'react';
import { ChevronDownIcon, DownloadIcon } from 'lucide-react';
import { useProject } from '../contexts/ProjectContext';
import { Modal } from './ui';

interface ProjectDropdownProps {
  onDownloadPdf: () => void;
  onDownloadSource: () => void;
}

export default function ProjectDropdown({ onDownloadPdf, onDownloadSource }: ProjectDropdownProps) {
  const { currentProject, renameProject, duplicateProject } = useProject();
  const [isOpen, setIsOpen] = useState(false);
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const handleRename = () => {
    if (currentProject) {
      setNewProjectName(currentProject.title);
      setIsRenameModalOpen(true);
      setIsOpen(false);
    }
  };

  const handleRenameSubmit = () => {
    if (currentProject && newProjectName.trim()) {
      renameProject(currentProject.id, newProjectName.trim());
      setIsRenameModalOpen(false);
      setNewProjectName('');
    }
  };

  const handleMakeCopy = () => {
    if (currentProject) {
      duplicateProject(currentProject.id);
      setIsOpen(false);
    }
  };

  const handleDownloadPdf = () => {
    onDownloadPdf();
    setIsOpen(false);
  };

  const handleDownloadSource = () => {
    onDownloadSource();
    setIsOpen(false);
  };

  if (!currentProject) return null;

  return (
    <>
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 px-2.5 py-1 hover:bg-surface-muted rounded-xs transition-colors duration-100 group"
        >
          <span className="text-sm font-medium text-text">{currentProject.title}</span>
          <ChevronDownIcon className="w-3.5 h-3.5 text-text-subtle group-hover:text-text-muted transition-colors" />
        </button>

        {/* Dropdown menu */}
        {isOpen && (
          <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-56 bg-surface border border-border rounded-md shadow-lg z-50 py-1">
            <button
              onClick={handleDownloadPdf}
              className="w-full text-left px-4 py-2 text-sm text-text hover:bg-surface-muted transition-colors duration-75 flex items-center gap-2"
            >
              <DownloadIcon className="w-4 h-4" strokeWidth={1.5} />
              Download as PDF
            </button>
            <button
              onClick={handleDownloadSource}
              className="w-full text-left px-4 py-2 text-sm text-text hover:bg-surface-muted transition-colors duration-75 flex items-center gap-2"
            >
              <DownloadIcon className="w-4 h-4" strokeWidth={1.5} />
              Download as source (.zip)
            </button>
            
            <div className="h-px bg-border my-1" />
            
            <button
              onClick={handleMakeCopy}
              className="w-full text-left px-4 py-2 text-sm text-text hover:bg-surface-muted transition-colors duration-75"
            >
              Make a copy
            </button>
            <button
              onClick={handleRename}
              className="w-full text-left px-4 py-2 text-sm text-text hover:bg-surface-muted transition-colors duration-75"
            >
              Rename
            </button>
          </div>
        )}
      </div>

      {/* Rename Modal */}
      <Modal
        isOpen={isRenameModalOpen}
        onClose={() => {
          setIsRenameModalOpen(false);
          setNewProjectName('');
        }}
        title="Rename Project"
        width="400px"
      >
        <div className="p-6">
          <label className="block text-sm font-medium text-text mb-2">
            Project Name
          </label>
          <input
            type="text"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleRenameSubmit();
              }
            }}
            className="w-full px-3 py-2 bg-background border border-border rounded-md text-text focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
            placeholder="Enter project name"
            autoFocus
          />
          <div className="flex justify-end gap-2 mt-6">
            <button
              onClick={() => {
                setIsRenameModalOpen(false);
                setNewProjectName('');
              }}
              className="px-4 py-2 text-sm font-medium text-text bg-surface border border-border hover:bg-surface-muted rounded-md transition-colors duration-100"
            >
              Cancel
            </button>
            <button
              onClick={handleRenameSubmit}
              disabled={!newProjectName.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-accent hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors duration-100"
            >
              Rename
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
