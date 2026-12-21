import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import App from './App';
import Landing from './components/Landing';
import UserManual from './components/UserManual';
import SelfHost from './components/SelfHost';
import ErrorBoundary from './components/ErrorBoundary';
import OnScreenKeyboard from './components/OnScreenKeyboard';
import { hasOnScreenKeyboard } from './platform';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app" element={<App />} />
          <Route path="/manual" element={<UserManual />} />
          <Route path="/self-host" element={<SelfHost />} />
        </Routes>
      </HashRouter>
      {hasOnScreenKeyboard && <OnScreenKeyboard />}
    </ErrorBoundary>
  </React.StrictMode>
);
