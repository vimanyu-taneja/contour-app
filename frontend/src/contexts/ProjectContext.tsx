/**
 * ProjectContext.tsx
 * 
 * Context for managing current project and files
 */

import { createContext, useContext, useState, useCallback, ReactNode, useEffect } from 'react';
import { nanoid } from 'nanoid';
import { Project, ProjectFile } from '../types/project';

interface ProjectContextType {
  projects: Project[];
  currentProject: Project | null;
  currentFile: ProjectFile | null;
  userName: string;
  setCurrentProject: (project: Project | null) => void;
  setCurrentFile: (file: ProjectFile | null) => void;
  updateFileContent: (filePath: string, content: string) => void;
  createProject: (title: string) => Project;
  deleteProject: (projectId: string) => void;
  renameProject: (projectId: string, newTitle: string) => void;
  duplicateProject: (projectId: string) => Project;
  addFile: (file: ProjectFile) => void;
  deleteFile: (filePath: string) => void;
  renameFile: (oldPath: string, newName: string) => void;
  updateUserName: (name: string) => void;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

const STORAGE_KEY = 'contour-projects';
const USER_NAME_STORAGE_KEY = 'contour-user-name';

// Create demo project with references.bib
const createDemoProject = (): Project => {
  const mainTexContent = `\\documentclass[11pt]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath}
\\usepackage{multicol}

\\title{Welcome to Contour}
\\author{Your Name}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{What is Contour?}

\\textbf{Contour} is an open-source, AI-powered \\LaTeX{} editor for researchers and academics. Choose from leading AI providers (OpenAI, Anthropic, Google), self-host with ease, and maintain full control of your documents.

\\subsection{Key Features}

\\begin{itemize}
  \\item \\textbf{AI-Powered:} Chat, tab autocomplete, and Cmd+K quick actions
  \\item \\textbf{Smart Citations:} Integrates with Mendeley, Zotero, and EndNote
  \\item \\textbf{Collaboration:} Built-in Git integration and collaborative comments
  \\item \\textbf{Customizable:} Themes, layouts, and keyboard shortcuts
\\end{itemize}

\\section{AI Assistance Examples}

\\begin{multicols}{2}
\\subsection*{Mathematical Content}

Ask: \\textit{\`\`Add the quadratic formula.''}

The quadratic formula:
\\[
  x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
\\]

\\subsection*{Tables}

Ask: \\textit{\`\`Create a comparison table.''}

\\vspace{0.5em}

\\begin{tabular}{|l|l|}
\\hline
\\textbf{Method} & \\textbf{Type} \\\\
\\hline
Method A & Fast \\\\
Method B & Precise \\\\
\\hline
\\end{tabular}

\\columnbreak

\\subsection*{Writing Assistance}

\\begin{itemize}
  \\item \`\`Proofread this.''
  \\item \`\`Summarize in 200 words.''
  \\item \`\`Add citations.''
  \\item \`\`Expand with details.''
\\end{itemize}

\\subsection*{Formatting}

\\begin{itemize}
  \\item \`\`Fix equation formatting.''
  \\item \`\`Add a bibliography.''
  \\item \`\`Generate an abstract.''
\\end{itemize}

\\end{multicols}

\\vspace{1em}

Since Contour is open source, you can customize anything or add new features. Configure your AI provider in settings and connect your reference manager to get started. Happy writing!

\\end{document}`;

  const referencesBibContent = `@book{knuth1984texbook,
  title={The TeXbook},
  author={Knuth, Donald Ervin},
  volume={3},
  year={1984},
  publisher={Addison-Wesley}
}

@book{lamport1994latex,
  title={LaTeX: A Document Preparation System},
  author={Lamport, Leslie},
  year={1994},
  publisher={Addison-Wesley}
}

@article{example2024,
  title={An Example Article},
  author={Smith, John and Doe, Jane},
  journal={Journal of Examples},
  volume={42},
  number={1},
  pages={1--10},
  year={2024}
}`;

  return {
    id: nanoid(10),
    title: 'Demo Project',
    createdAt: new Date(),
    updatedAt: new Date(),
    mainFile: 'main.tex',
    files: [
      {
        id: nanoid(10),
        name: 'main.tex',
        type: 'file',
        path: 'main.tex',
        extension: '.tex',
        content: mainTexContent,
      },
      {
        id: nanoid(10),
        name: 'references.bib',
        type: 'file',
        path: 'references.bib',
        extension: '.bib',
        content: referencesBibContent,
      },
    ],
  };
};

// Load projects from localStorage
const loadProjects = (): Project[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      // Convert date strings back to Date objects
      return parsed.map((p: any) => ({
        ...p,
        createdAt: new Date(p.createdAt),
        updatedAt: new Date(p.updatedAt),
      }));
    }
  } catch (error) {
    console.error('Error loading projects:', error);
  }
  
  // Return demo project if no projects exist
  return [createDemoProject()];
};

// Save projects to localStorage
const saveProjects = (projects: Project[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch (error) {
    console.error('Error saving projects:', error);
  }
};

// Load user name from localStorage
const loadUserName = (): string => {
  try {
    const stored = localStorage.getItem(USER_NAME_STORAGE_KEY);
    if (stored) {
      return stored;
    }
  } catch (error) {
    console.error('Error loading user name:', error);
  }
  return 'Your Name';
};

// Save user name to localStorage
const saveUserName = (name: string) => {
  try {
    localStorage.setItem(USER_NAME_STORAGE_KEY, name);
  } catch (error) {
    console.error('Error saving user name:', error);
  }
};

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>(loadProjects);
  const [currentProject, setCurrentProjectState] = useState<Project | null>(null);
  const [currentFile, setCurrentFile] = useState<ProjectFile | null>(null);
  const [userName, setUserNameState] = useState<string>(loadUserName);

  // Save to localStorage whenever projects change
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  // Update document title based on current project
  useEffect(() => {
    if (currentProject) {
      document.title = `${currentProject.title} - Contour`;
    } else {
      document.title = 'Contour';
    }
  }, [currentProject]);

  const setCurrentProject = useCallback((project: Project | null) => {
    setCurrentProjectState(project);
    // Set the main file as current when switching projects
    if (project) {
      const mainFile = project.files.find(f => f.path === project.mainFile);
      setCurrentFile(mainFile || project.files[0] || null);
    } else {
      setCurrentFile(null);
    }
  }, []);

  const updateFileContent = useCallback((filePath: string, content: string) => {
    if (!currentProject) return;

    const updateFileInTree = (files: ProjectFile[]): ProjectFile[] => {
      return files.map(file => {
        if (file.path === filePath) {
          return { ...file, content };
        }
        if (file.children) {
          return { ...file, children: updateFileInTree(file.children) };
        }
        return file;
      });
    };

    // Helper to find file in tree
    const findFileInTree = (files: ProjectFile[], path: string): ProjectFile | null => {
      for (const file of files) {
        if (file.path === path) return file;
        if (file.children) {
          const found = findFileInTree(file.children, path);
          if (found) return found;
        }
      }
      return null;
    };

    const updatedFiles = updateFileInTree(currentProject.files);
    const updatedProject = {
      ...currentProject,
      files: updatedFiles,
      updatedAt: new Date(),
    };

    setCurrentProjectState(updatedProject);
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));

    // Update current file with the new reference from the updated project
    if (currentFile?.path === filePath) {
      const updatedFile = findFileInTree(updatedFiles, filePath);
      if (updatedFile) {
        setCurrentFile(updatedFile);
      }
    }
  }, [currentProject, currentFile]);

  const createProject = useCallback((title: string): Project => {
    const newProject: Project = {
      id: nanoid(10),
      title,
      createdAt: new Date(),
      updatedAt: new Date(),
      mainFile: 'main.tex',
      files: [
        {
          id: nanoid(10),
          name: 'main.tex',
          type: 'file',
          path: 'main.tex',
          extension: '.tex',
          content: `\\documentclass[11pt]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath}
\\usepackage{multicol}

\\title{Welcome to Contour}
\\author{Your Name}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{What is Contour?}

\\textbf{Contour} is an open-source, AI-powered \\LaTeX{} editor for researchers and academics. Choose from leading AI providers (OpenAI, Anthropic, Google), self-host with ease, and maintain full control of your documents.

\\subsection{Key Features}

\\begin{itemize}
  \\item \\textbf{AI-Powered:} Chat, tab autocomplete, and Cmd+K quick actions
  \\item \\textbf{Smart Citations:} Integrates with Mendeley, Zotero, and EndNote
  \\item \\textbf{Collaboration:} Built-in Git integration and collaborative comments
  \\item \\textbf{Customizable:} Themes, layouts, and keyboard shortcuts
\\end{itemize}

\\section{AI Assistance Examples}

\\begin{multicols}{2}
\\subsection*{Mathematical Content}

Ask: \\textit{\`\`Add the quadratic formula.''}

The quadratic formula:
\\[
  x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
\\]

\\subsection*{Tables}

Ask: \\textit{\`\`Create a comparison table.''}

\\vspace{0.5em}

\\begin{tabular}{|l|l|}
\\hline
\\textbf{Method} & \\textbf{Type} \\\\
\\hline
Method A & Fast \\\\
Method B & Precise \\\\
\\hline
\\end{tabular}

\\columnbreak

\\subsection*{Writing Assistance}

\\begin{itemize}
  \\item \`\`Proofread this.''
  \\item \`\`Summarize in 200 words.''
  \\item \`\`Add citations.''
  \\item \`\`Expand with details.''
\\end{itemize}

\\subsection*{Formatting}

\\begin{itemize}
  \\item \`\`Fix equation formatting.''
  \\item \`\`Add a bibliography.''
  \\item \`\`Generate an abstract.''
\\end{itemize}

\\end{multicols}

\\vspace{1em}

Since Contour is open source, you can customize anything or add new features. Configure your AI provider in settings and connect your reference manager to get started. Happy writing!

\\end{document}`,
        },
        {
          id: nanoid(10),
          name: 'references.bib',
          type: 'file',
          path: 'references.bib',
          extension: '.bib',
          content: `@book{knuth1984texbook,
  title={The TeXbook},
  author={Knuth, Donald Ervin},
  volume={3},
  year={1984},
  publisher={Addison-Wesley}
}

@book{lamport1994latex,
  title={LaTeX: A Document Preparation System},
  author={Lamport, Leslie},
  year={1994},
  publisher={Addison-Wesley}
}

@article{example2024,
  title={An Example Article},
  author={Smith, John and Doe, Jane},
  journal={Journal of Examples},
  volume={42},
  number={1},
  pages={1--10},
  year={2024}
}`,
        },
      ],
    };

    setProjects(prev => [...prev, newProject]);
    return newProject;
  }, []);

  const deleteProject = useCallback((projectId: string) => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    if (currentProject?.id === projectId) {
      setCurrentProject(null);
    }
  }, [currentProject, setCurrentProject]);

  const renameProject = useCallback((projectId: string, newTitle: string) => {
    setProjects(prev => prev.map(p => 
      p.id === projectId 
        ? { ...p, title: newTitle, updatedAt: new Date() }
        : p
    ));
    
    if (currentProject?.id === projectId) {
      setCurrentProjectState({ ...currentProject, title: newTitle, updatedAt: new Date() });
    }
  }, [currentProject]);

  const duplicateProject = useCallback((projectId: string): Project => {
    const project = projects.find(p => p.id === projectId);
    if (!project) throw new Error('Project not found');

    const newProject: Project = {
      ...project,
      id: nanoid(10),
      title: `${project.title} (Copy)`,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    setProjects(prev => [...prev, newProject]);
    return newProject;
  }, [projects]);

  const addFile = useCallback((file: ProjectFile) => {
    if (!currentProject) return;

    const updatedProject = {
      ...currentProject,
      files: [...currentProject.files, file],
      updatedAt: new Date(),
    };

    setCurrentProjectState(updatedProject);
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
  }, [currentProject]);

  const deleteFile = useCallback((filePath: string) => {
    if (!currentProject) return;

    const deleteFromTree = (files: ProjectFile[]): ProjectFile[] => {
      return files.filter(file => {
        if (file.path === filePath) return false;
        if (file.children) {
          file.children = deleteFromTree(file.children);
        }
        return true;
      });
    };

    const updatedProject = {
      ...currentProject,
      files: deleteFromTree(currentProject.files),
      updatedAt: new Date(),
    };

    setCurrentProjectState(updatedProject);
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));

    if (currentFile?.path === filePath) {
      setCurrentFile(null);
    }
  }, [currentProject, currentFile]);

  const renameFile = useCallback((oldPath: string, newName: string) => {
    if (!currentProject) return;

    const renameInTree = (files: ProjectFile[]): ProjectFile[] => {
      return files.map(file => {
        if (file.path === oldPath) {
          const newPath = oldPath.includes('/') 
            ? oldPath.substring(0, oldPath.lastIndexOf('/') + 1) + newName
            : newName;
          return { ...file, name: newName, path: newPath };
        }
        if (file.children) {
          return { ...file, children: renameInTree(file.children) };
        }
        return file;
      });
    };

    const updatedProject = {
      ...currentProject,
      files: renameInTree(currentProject.files),
      updatedAt: new Date(),
    };

    setCurrentProjectState(updatedProject);
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
  }, [currentProject]);

  const updateUserName = useCallback((name: string) => {
    setUserNameState(name);
    saveUserName(name);
  }, []);

  return (
    <ProjectContext.Provider
      value={{
        projects,
        currentProject,
        currentFile,
        userName,
        setCurrentProject,
        setCurrentFile,
        updateFileContent,
        createProject,
        deleteProject,
        renameProject,
        duplicateProject,
        addFile,
        deleteFile,
        renameFile,
        updateUserName,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}
