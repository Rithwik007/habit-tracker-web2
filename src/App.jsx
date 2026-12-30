import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Meadow from './meadow/Meadow';
import { useTheme } from './context/ThemeContext';
import NavBar from './components/NavBar';
import SyncStatus from './components/SyncStatus';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';

const MonthlyPage = lazy(() => import('./pages/MonthlyPage'));
const ProgressPage = lazy(() => import('./pages/ProgressPage'));
const ManageHabitsPage = lazy(() => import('./pages/ManageHabitsPage'));
const NotesPage = lazy(() => import('./pages/NotesPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const SetupPage = lazy(() => import('./pages/SetupPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const CoachPage = lazy(() => import('./pages/CoachPage'));
const ProfilesPage = lazy(() => import('./pages/ProfilesPage'));

const signedIn = (page) => <ProtectedRoute>{page}</ProtectedRoute>;

export default function App() {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]); // braces matter: newer browsers return a promise here
  const isAuthPage = ['/login', '/register', '/setup'].includes(pathname);

  return (
    <div className="layout">
      {theme === 'mastery' && <Meadow />}
      {!isAuthPage && <NavBar />}
      <main className={isAuthPage ? undefined : 'main-content'}>
        <SyncStatus />
        <Suspense fallback={<div className="page-loading" role="status">Loading…</div>}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/setup" element={signedIn(<SetupPage />)} />
            <Route path="/" element={signedIn(<HomePage />)} />
            <Route path="/monthly" element={signedIn(<MonthlyPage />)} />
            <Route path="/analytics" element={<Navigate to="/progress" replace />} />
            <Route path="/progress" element={signedIn(<ProgressPage />)} />
            <Route path="/notes" element={signedIn(<NotesPage />)} />
            <Route path="/manage" element={signedIn(<ManageHabitsPage />)} />
            <Route path="/coach" element={signedIn(<CoachPage />)} />
            <Route path="/profiles" element={signedIn(<ProfilesPage />)} />
            <Route path="/admin" element={signedIn(<AdminPage />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
