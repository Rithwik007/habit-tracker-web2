import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import '@fontsource-variable/gabarito'
import '@fontsource-variable/figtree'
import '@fontsource-variable/geologica'
import '@fontsource-variable/archivo/wdth.css'
import './styles/base.css'
import './styles/sky.css'
import './styles/nav.css'
import './styles/today.css'
import './styles/pages.css'
import './styles/coach.css'
import './styles/plan.css'
import './styles/meadow.css'
import './styles/enso.css'
import { ToastProvider } from './context/ToastContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { DataProvider } from './context/DataContext.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { NotificationProvider } from './context/NotificationContext.jsx'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="page-error" role="alert">
          <h1>Something went wrong</h1>
          <p>Your check-ins are safe. Reloading usually fixes this.</p>
          <button type="button" className="add-btn" onClick={() => window.location.reload()}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <DataProvider>
              <NotificationProvider>
                <ThemeProvider>
                  <App />
                </ThemeProvider>
              </NotificationProvider>
            </DataProvider>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
)

// Register Service Worker
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.warn('SW registration failed:', err);
    });
  });
}
