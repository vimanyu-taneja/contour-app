/**
 * Dashboard.tsx
 * 
 * Project dashboard with list of projects and actions
 */

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProject } from '../contexts/ProjectContext';
import { Modal } from './ui';
import { 
  LoaderPinwheel, 
  ChevronDownIcon, 
  MoreVerticalIcon,
  SparklesIcon,
  PlusIcon,
  SearchIcon,
} from 'lucide-react';

interface DropdownPosition {
  top: number;
  right: number;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { projects, createProject, deleteProject, renameProject, duplicateProject, setCurrentProject, userName, updateUserName } = useProject();
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
  const [isEditNameModalOpen, setIsEditNameModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState('');
  const [copyProjectName, setCopyProjectName] = useState('');
  const [editedUserName, setEditedUserName] = useState('');
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [dropdownPosition, setDropdownPosition] = useState<DropdownPosition | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const handleOpenDropdown = useCallback((e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    if (openDropdownId === projectId) {
      setOpenDropdownId(null);
      setDropdownPosition(null);
    } else {
      const button = e.currentTarget as HTMLElement;
      const rect = button.getBoundingClientRect();
      setDropdownPosition({
        top: rect.bottom + 4,
        right: window.innerWidth - rect.right,
      });
      setOpenDropdownId(projectId);
    }
  }, [openDropdownId]);

  const closeDropdown = useCallback(() => {
    setOpenDropdownId(null);
    setDropdownPosition(null);
  }, []);

  const handleCreateProject = useCallback(() => {
    const project = createProject('Untitled Project');
    setCurrentProject(project);
    navigate(`/editor/${project.id}`);
  }, [createProject, setCurrentProject, navigate]);

  const handleOpenProject = useCallback((projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (project) {
      setCurrentProject(project);
      navigate(`/editor/${projectId}`);
    }
  }, [projects, setCurrentProject, navigate]);

  const handleRename = useCallback((projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (project) {
      setSelectedProjectId(projectId);
      setNewProjectName(project.title);
      setIsRenameModalOpen(true);
      closeDropdown();
    }
  }, [projects, closeDropdown]);

  const handleRenameSubmit = useCallback(() => {
    if (selectedProjectId && newProjectName.trim()) {
      renameProject(selectedProjectId, newProjectName.trim());
      setIsRenameModalOpen(false);
      setSelectedProjectId(null);
      setNewProjectName('');
    }
  }, [selectedProjectId, newProjectName, renameProject]);

  const handleDeleteClick = useCallback((projectId: string) => {
    setSelectedProjectId(projectId);
    setIsDeleteModalOpen(true);
    closeDropdown();
  }, [closeDropdown]);

  const handleDeleteConfirm = useCallback(() => {
    if (selectedProjectId) {
      deleteProject(selectedProjectId);
      setIsDeleteModalOpen(false);
      setSelectedProjectId(null);
    }
  }, [selectedProjectId, deleteProject]);

  const handleDuplicate = useCallback((projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (project) {
      setSelectedProjectId(projectId);
      setCopyProjectName(`${project.title} (Copy)`);
      setIsCopyModalOpen(true);
      closeDropdown();
    }
  }, [projects, closeDropdown]);

  const handleCopySubmit = useCallback(() => {
    if (selectedProjectId && copyProjectName.trim()) {
      const project = projects.find(p => p.id === selectedProjectId);
      if (project) {
        // Create a copy with the new name
        const newProject = duplicateProject(selectedProjectId);
        renameProject(newProject.id, copyProjectName.trim());
      }
      setIsCopyModalOpen(false);
      setSelectedProjectId(null);
      setCopyProjectName('');
    }
  }, [selectedProjectId, copyProjectName, projects, duplicateProject, renameProject]);

  const handleEditNameClick = useCallback(() => {
    setEditedUserName(userName);
    setIsEditNameModalOpen(true);
  }, [userName]);

  const handleNameSubmit = useCallback(() => {
    if (editedUserName.trim()) {
      updateUserName(editedUserName.trim());
      setIsEditNameModalOpen(false);
      setEditedUserName('');
    }
  }, [editedUserName, updateUserName]);

  // Get initials from user name
  const getUserInitials = (name: string) => {
    return name
      .split(' ')
      .map(part => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Filter projects based on search query and sort by last updated (newest first)
  const filteredProjects = useMemo(() => {
    let result = projects;
    
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(project => 
        project.title.toLowerCase().includes(query)
      );
    }
    
    // Sort by updatedAt in descending order (newest first)
    return [...result].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }, [projects, searchQuery]);

  const formatDate = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    
    return date.toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric', 
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined 
    });
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="h-16 border-b border-border bg-surface flex items-center justify-between px-6 flex-shrink-0">
        {/* Left: Logo and title */}
        <div className="flex items-center gap-3">
          <LoaderPinwheel className="w-6 h-6 text-text-muted" strokeWidth={1.5} />
          <span className="text-lg font-semibold text-text">Contour</span>
        </div>

        {/* Right: User menu */}
        <div className="flex items-center gap-2">
          <button 
            onClick={handleEditNameClick}
            className="flex items-center gap-2 px-3 py-2 hover:bg-surface-muted rounded-md transition-colors duration-100 group"
          >
            <div className="w-8 h-8 rounded-full bg-accent-muted text-accent flex items-center justify-center text-sm font-medium">
              {getUserInitials(userName)}
            </div>
            <span className="text-sm text-text">{userName}</span>
            <ChevronDownIcon className="w-4 h-4 text-text-muted group-hover:text-text transition-colors" />
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 overflow-auto px-6 py-8">
        <div className="max-w-7xl mx-auto">
          {/* Page header */}
          <div className="mb-8">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-3xl font-semibold text-text mb-1">Projects</h1>
                <p className="text-sm text-text-muted">Manage and edit your projects</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    // TODO: Implement AI generation
                    console.log('Generate with AI');
                  }}
                  className="flex items-center gap-2 h-9 px-4 text-sm font-medium text-text bg-surface border border-border hover:bg-surface-muted rounded-md transition-colors duration-100"
                >
                  <SparklesIcon className="w-4 h-4" strokeWidth={1.5} />
                  Generate with AI
                </button>
                <button
                  onClick={handleCreateProject}
                  className="flex items-center gap-2 h-9 px-4 text-sm font-medium text-white bg-accent hover:bg-accent/90 rounded-md transition-colors duration-100 shadow-sm"
                >
                  <PlusIcon className="w-4 h-4" strokeWidth={2} />
                  New project
                </button>
              </div>
            </div>

            {/* Search bar */}
            <div className="relative max-w-md">
              <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-10 pr-4 bg-surface border border-border rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
              />
            </div>
          </div>

          {/* Projects table */}
          <div className="bg-surface border border-border rounded-lg">
            {filteredProjects.length === 0 ? (
              <div className="p-12 text-center">
                {searchQuery ? (
                  <>
                    <p className="text-text-muted mb-2">No projects found</p>
                    <button
                      onClick={() => setSearchQuery('')}
                      className="text-accent hover:text-accent/80 text-sm font-medium"
                    >
                      Clear search
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-text-muted mb-4">No projects yet</p>
                    <button
                      onClick={handleCreateProject}
                      className="text-accent hover:text-accent/80 text-sm font-medium"
                    >
                      Create your first project
                    </button>
                  </>
                )}
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-surface-muted border-b border-border">
                  <tr>
                    <th className="text-left px-6 py-3 text-xs font-medium text-text-muted uppercase tracking-wider">
                      Title
                    </th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-text-muted uppercase tracking-wider">
                      Last Updated
                    </th>
                    <th className="w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.map((project) => (
                    <tr
                      key={project.id}
                      className="hover:bg-surface-muted transition-colors duration-75 cursor-pointer border-t border-border"
                      onClick={() => handleOpenProject(project.id)}
                    >
                      <td className="px-6 py-4 text-sm text-text font-medium">
                        {project.title}
                      </td>
                      <td className="px-6 py-4 text-sm text-text-muted">
                        {formatDate(project.updatedAt)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={(e) => handleOpenDropdown(e, project.id)}
                          className="p-1 hover:bg-background rounded transition-colors duration-75"
                        >
                          <MoreVerticalIcon className="w-4 h-4 text-text-muted" strokeWidth={1.5} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </main>

      {/* Dropdown menu - rendered as fixed portal */}
      {openDropdownId && dropdownPosition && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={closeDropdown}
          />
          <div 
            className="fixed w-48 bg-surface border border-border rounded-md shadow-lg z-50 py-1"
            style={{
              top: dropdownPosition.top,
              right: dropdownPosition.right,
            }}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDuplicate(openDropdownId);
              }}
              className="w-full text-left px-4 h-9 text-sm text-text hover:bg-surface-muted transition-colors duration-75 flex items-center"
            >
              Make a copy
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleRename(openDropdownId);
              }}
              className="w-full text-left px-4 h-9 text-sm text-text hover:bg-surface-muted transition-colors duration-75 flex items-center"
            >
              Rename
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteClick(openDropdownId);
              }}
              className="w-full text-left px-4 h-9 text-sm text-red-500 hover:bg-red-500/10 transition-colors duration-75 flex items-center"
            >
              Delete
            </button>
          </div>
        </>
      )}

      {/* Copy Modal */}
      <Modal
        isOpen={isCopyModalOpen}
        onClose={() => {
          setIsCopyModalOpen(false);
          setSelectedProjectId(null);
          setCopyProjectName('');
        }}
        title="Duplicate Project"
        width="400px"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="space-y-2 mb-5">
            <label className="block text-sm font-medium text-text">
              Name
            </label>
            <input
              type="text"
              value={copyProjectName}
              onChange={(e) => setCopyProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && copyProjectName.trim()) {
                  handleCopySubmit();
                }
              }}
              className="w-full h-9 px-3 bg-background border border-border rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent transition-all duration-150"
              placeholder="My Project (Copy)"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setIsCopyModalOpen(false);
                setSelectedProjectId(null);
                setCopyProjectName('');
              }}
              className="h-8 px-3 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-muted rounded-md transition-colors duration-150"
            >
              Cancel
            </button>
            <button
              onClick={handleCopySubmit}
              disabled={!copyProjectName.trim()}
              className="h-8 px-4 text-sm font-medium text-white bg-accent hover:bg-accent/90 rounded-md transition-all duration-150 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Duplicate
            </button>
          </div>
        </div>
      </Modal>

      {/* Rename Modal */}
      <Modal
        isOpen={isRenameModalOpen}
        onClose={() => {
          setIsRenameModalOpen(false);
          setSelectedProjectId(null);
          setNewProjectName('');
        }}
        title="Rename Project"
        width="400px"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="space-y-2 mb-5">
            <label className="block text-sm font-medium text-text">
              Name
            </label>
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newProjectName.trim()) {
                  handleRenameSubmit();
                }
              }}
              className="w-full h-9 px-3 bg-background border border-border rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent transition-all duration-150"
              placeholder="My Project"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setIsRenameModalOpen(false);
                setSelectedProjectId(null);
                setNewProjectName('');
              }}
              className="h-8 px-3 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-muted rounded-md transition-colors duration-150"
            >
              Cancel
            </button>
            <button
              onClick={handleRenameSubmit}
              disabled={!newProjectName.trim()}
              className="h-8 px-4 text-sm font-medium text-white bg-accent hover:bg-accent/90 rounded-md transition-all duration-150 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Rename
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setSelectedProjectId(null);
        }}
        title="Delete Project"
        width="400px"
      >
        <div className="px-5 pt-5 pb-4">
          <p className="text-sm text-text-muted leading-relaxed mb-5">
            This will permanently delete all files and content. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setIsDeleteModalOpen(false);
                setSelectedProjectId(null);
              }}
              className="h-8 px-3 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-muted rounded-md transition-colors duration-150"
            >
              Cancel
            </button>
            <button
              onClick={handleDeleteConfirm}
              className="h-8 px-4 text-sm font-medium text-white bg-red-500 hover:bg-red-600 rounded-md transition-all duration-150 shadow-sm"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Name Modal */}
      <Modal
        isOpen={isEditNameModalOpen}
        onClose={() => {
          setIsEditNameModalOpen(false);
          setEditedUserName('');
        }}
        title="Edit Name"
        width="400px"
      >
        <div className="px-5 pt-5 pb-4">
          <div className="space-y-2 mb-5">
            <label className="block text-sm font-medium text-text">
              Your Name
            </label>
            <input
              type="text"
              value={editedUserName}
              onChange={(e) => setEditedUserName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && editedUserName.trim()) {
                  handleNameSubmit();
                }
              }}
              className="w-full h-9 px-3 bg-background border border-border rounded-md text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent transition-all duration-150"
              placeholder="Your Name"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => {
                setIsEditNameModalOpen(false);
                setEditedUserName('');
              }}
              className="h-8 px-3 text-sm font-medium text-text-muted hover:text-text hover:bg-surface-muted rounded-md transition-colors duration-150"
            >
              Cancel
            </button>
            <button
              onClick={handleNameSubmit}
              disabled={!editedUserName.trim()}
              className="h-8 px-4 text-sm font-medium text-white bg-accent hover:bg-accent/90 rounded-md transition-all duration-150 shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Save
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
