import {createRoot} from 'react-dom/client';
import App, {AppErrorBoundary} from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
