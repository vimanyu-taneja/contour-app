/**
 * App.tsx
 * 
 * Main application component with routing
 */

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ProjectProvider } from './contexts/ProjectContext';
import Dashboard from './components/Dashboard';
import EditorView from './components/EditorView';

function App() {
  return (
    <Router>
      <ProjectProvider>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/editor/:projectId" element={<EditorView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ProjectProvider>
    </Router>
  );
}

export default App;
