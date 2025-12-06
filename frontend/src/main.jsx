import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './styles/theme-light.css';
import './styles/components.css';
import './styles/auth.css';
import './styles/modern-dashboard.css';
import './styles/navigation.css';
import './styles/dashboard.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
