import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, profile, profileError, loading, refreshProfile, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <div className="page-loading" role="status">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!profile) {
    // Never guess here: treating "server unreachable" as "new user" would
    // send existing people back through setup.
    if (!profileError) return <div className="page-loading" role="status">Loading your habits…</div>;
    return (
      <div className="page-error" role="alert">
        <h1>We could not load your account</h1>
        <p>{profileError}</p>
        <button type="button" className="add-btn" onClick={refreshProfile}>Try again</button>
        <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
      </div>
    );
  }
  const needsSetup = profile.onboardingCompleted !== true;
  if (needsSetup && location.pathname !== '/setup') return <Navigate to="/setup" replace />;
  if (!needsSetup && location.pathname === '/setup') return <Navigate to="/" replace />;
  return children;
}
