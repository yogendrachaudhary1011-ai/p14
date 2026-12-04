import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { PortfolioProvider } from './context/PortfolioContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <PortfolioProvider>
        <App />
      </PortfolioProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
