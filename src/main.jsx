import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import './styles.css';
import './features.css';
import './workspace.css';
import './features/importedResume/styles.css';
import './studio-workspace.css';
import './theme-green.css';
import { applyTheme, initialTheme } from './lib/theme.js';
import ErrorBoundary from './components/ErrorBoundary.jsx';

applyTheme(initialTheme());
createRoot(document.getElementById('root')).render(<React.StrictMode><ErrorBoundary><App /></ErrorBoundary></React.StrictMode>);
