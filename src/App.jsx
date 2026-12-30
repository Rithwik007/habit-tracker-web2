import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Meadow from './meadow/Meadow';
import { useTheme } from './context/ThemeContext';
import NavBar from './components/NavBar';
import SyncStatus from './components/SyncStatus';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';

/** After an update the old files are gone: reload once to get the new ones, never in a loop. */
async function fetchPage(load) {
  try {
    return await load();
  } catch (err) {
    const last = Number(sessionStorage.getItem('hm:reloaded')) || 0;
    if (!navigator.onLine || Date.now() - last < 30_000) throw err;
    sessionStorage.setItem('hm:reloaded', String(Date.now()));
    window.location.reload();
    return new Promise(() => {}); // keep showing "Loading" until then
  }
}
const page = (load) => lazy(() => fetchPage(load));

const pages = {
  monthly: () => import('./pages/MonthlyPage'), progress: () => import('./pages/ProgressPage'), manage: () => import('./pages/ManageHabitsPage'),
  notes: () => import('./pages/NotesPage'), coach: () => import('./pages/CoachPage'), profiles: () => import('./pages/ProfilesPage')
};
/** Fetched once the app is calm, so every page opens offline and after an update has replaced the files. */
export const loadPages = () => Promise.allSettled(Object.values(pages).map(load => load()));

const MonthlyPage = page(pages.monthly);
const ProgressPage = page(pages.progress);
const ManageHabitsPage = page(pages.manage);
const NotesPage = page(pages.notes);
const LoginPage = page(() => import('./pages/LoginPage'));
const RegisterPage = page(() => import('./pages/RegisterPage'));
const SetupPage = page(() => import('./pages/SetupPage'));
const AdminPage = page(() => import('./pages/AdminPage'));
const CoachPage = page(pages.coach);
const ProfilesPage = page(pages.profiles);

const signedIn = (page) => <ProtectedRoute>{page}</ProtectedRoute>;

export default function App() {
  const { pathname } = useLocation();
  const { theme, known } = useTheme();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]); // braces matter: newer browsers return a promise here
  const isAuthPage = ['/login', '/register', '/setup'].includes(pathname);

  return (
    <div className="layout">
      {theme === 'mastery' && known && <Meadow />}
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
