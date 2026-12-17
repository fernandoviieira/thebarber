import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register'
import ErrorBoundary from './components/ErrorBoundary';
import { DialogHost } from './lib/dialog';
import { installErrorReporting } from './lib/errorReporter';

installErrorReporting();


// Registra o service worker para habilitar o PWA
registerSW({ immediate: true })

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
      <DialogHost />
    </ErrorBoundary>
  </React.StrictMode>
);
