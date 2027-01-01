import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { WorkspaceThemeProvider } from './context/WorkspaceUiContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <WorkspaceThemeProvider>
    <App />
  </WorkspaceThemeProvider>,
);
