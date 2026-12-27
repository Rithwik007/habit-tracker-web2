import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PasswordField from '../components/PasswordField';
import { authErrorMessage } from '../utils/authErrors';

export default function LoginPage() {
  const { user, signIn, signInWithGoogle, resetPassword } = useAuth();
  const { addToast } = useToast();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from?.pathname || '/'} replace />;

  const run = async (action, success) => {
    setBusy(true);
    const { error } = await action();
    setBusy(false);
    if (error) addToast(authErrorMessage(error), 'error');
    else if (success) addToast(success);
  };
  const forgot = () => (email
    ? run(() => resetPassword(email), 'If that email has an account, a reset link is on its way.')
    : addToast('Type your email address first', 'error'));

  return (
    <div className="auth-card">
      <h1 className="auth-title">Habit Mastery</h1>
      <form className="auth-form" onSubmit={e => { e.preventDefault(); run(() => signIn(email, password)); }}>
        <label>Email<input className="field" type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <PasswordField label="Password" name="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        <button type="submit" className="add-btn" disabled={busy}>{busy ? 'One moment…' : 'Sign in'}</button>
      </form>
      <button type="button" className="google-btn" disabled={busy} onClick={() => run(signInWithGoogle)}>Continue with Google</button>
      <p className="auth-footer"><button type="button" className="link-btn" disabled={busy} onClick={forgot}>Forgot password?</button><Link to="/register">Create an account</Link></p>
    </div>
  );
}
