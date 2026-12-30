import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import Flower from './Flower';
import { setSound, useSound } from '../sound';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme, THEMES } from '../context/ThemeContext';
import { errorMessage } from '../api';
import { toAvatar } from '../utils/resizeImage';
import { authErrorMessage } from '../utils/authErrors';

export default function ProfileModal({ onClose }) {
  const { user, profile, signOut, updateProfile, isAdmin, deleteAccount } = useAuth();
  const { addToast } = useToast();
  const { theme, setTheme } = useTheme();
  const sound = useSound() ?? (theme === 'enso' ? 'on' : 'off');
  const dialog = useRef(null);
  const original = { name: profile?.display_name || user.displayName || '', photo: profile?.photoURL || user.photoURL || '' };
  const [name, setName] = useState(original.name);
  const [photo, setPhoto] = useState(original.photo);
  const [busy, setBusy] = useState(false);

  useEffect(() => { dialog.current.showModal(); }, []); // native dialog: traps focus, closes on Escape

  const pickPhoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      setPhoto(await toAvatar(file));
    } catch {
      addToast('That image could not be read', 'error');
    }
  };
  const save = async (e) => {
    e.preventDefault();
    const changes = {};
    if (name.trim() && name.trim() !== original.name) changes.display_name = name.trim();
    if (photo !== original.photo) changes.photoURL = photo;
    if (Object.keys(changes).length === 0) return onClose();
    setBusy(true);
    const { error } = await updateProfile(changes);
    setBusy(false);
    if (error) return addToast(errorMessage(error), 'error');
    addToast('Saved');
    onClose();
  };
  const remove = async () => {
    if (!window.confirm('Permanently delete your account and all your habits, notes and history? This cannot be undone.')) return;
    setBusy(true);
    const { error } = await deleteAccount();
    setBusy(false);
    if (error) addToast(error.response || error.isAxiosError ? errorMessage(error) : authErrorMessage(error), 'error');
    else onClose();
  };

  return (
    <dialog ref={dialog} className="modal" onClose={onClose} onClick={e => e.target === dialog.current && onClose()} aria-label="Your account">
      <form onSubmit={save}>
        <div className="card-header"><h2>Your account</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button></div>
        <label className="photo-picker">
          <span className="avatar large">{photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : [...(name || user.email || 'U')][0].toUpperCase()}</span>
          <span>Change photo</span>
          <input type="file" accept="image/*" onChange={pickPhoto} />
        </label>
        <label>Name<input className="field" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
        <p className="muted small">Signed in as {user.email}</p>
        <fieldset>
          <legend>Theme</legend>
          <div className="looks">{THEMES.map(t => <button key={t.id} type="button" className={`look ${t.id}`} aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}><span aria-hidden="true">{[0, 1, 2].map(i => <i key={i}>{t.id === 'mastery' && <Flower value={1} />}</i>)}</span><strong>{t.name}</strong><span>{t.text}</span></button>)}</div>
        </fieldset>
        <label className="check-label switch-row">Sounds<input type="checkbox" role="switch" checked={sound === 'on'} onChange={e => setSound(e.target.checked)} /></label>
        <button type="submit" className="add-btn" disabled={busy}>{busy ? 'One moment…' : 'Save'}</button>
        <div className="row spread">
          <button type="button" className="link-btn" onClick={signOut}>Sign out</button>
          {!isAdmin && <button type="button" className="link-btn danger" disabled={busy} onClick={remove}>Delete account</button>}
        </div>
      </form>
    </dialog>
  );
}
