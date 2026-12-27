import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PasswordField from '../components/PasswordField';
import { authErrorMessage } from '../utils/authErrors';

export default function RegisterPage() {
  const { signUp } = useAuth();
  const { addToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) {
      addToast('Use at least 8 characters, with a capital letter and a number.', 'error');
      return;
    }
    setBusy(true);
    const { error } = await signUp(email, password);
    setBusy(false);
    if (error) addToast(authErrorMessage(error), 'error');
    else setSent(true);
  };

  if (sent) {
    return (
      <div className="auth-card">
        <h1 className="auth-title">Check your email</h1>
        <p>We sent a link to <strong>{email}</strong>. Open it, then sign in. It may be in your spam folder.</p>
        <Link className="add-btn" to="/login">Go to sign in</Link>
      </div>
    );
  }
  return (
    <div className="auth-card">
      <h1 className="auth-title">Create your account</h1>
      <form className="auth-form" onSubmit={submit}>
        <label>Email<input className="field" type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <PasswordField label="Password" name="password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
        <p className="muted small">At least 8 characters, with a capital letter and a number.</p>
        <button type="submit" className="add-btn" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <p className="auth-footer"><Link to="/login">I already have an account</Link></p>
    </div>
  );
}
