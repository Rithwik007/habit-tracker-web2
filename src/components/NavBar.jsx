import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CalendarDays, Ellipsis, Layers, NotebookPen, Shield, Sparkles, SquarePen, Sunrise, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import TodayMark from '../enso/TodayMark';
import Lens from './Lens';
import ProfileModal from './ProfileModal';

// `MAIN` sits in the phone's dock; the rest opens from More. On a computer all are in the rail.
const MAIN = [
  { to: '/', icon: Sunrise, label: 'Today' },
  { to: '/monthly', icon: CalendarDays, label: 'Calendar' },
  { to: '/progress', icon: TrendingUp, label: 'Progress' },
  { to: '/manage', icon: SquarePen, label: 'Habits' }
];
const EXTRA = [
  { to: '/coach', icon: Sparkles, label: 'Coach' },
  { to: '/notes', icon: NotebookPen, label: 'Notes' },
  { to: '/profiles', icon: Layers, label: 'Profiles' },
  { to: '/admin', icon: Shield, label: 'Admin', admin: true }
];

export default function NavBar() {
  const { user, profile, isAdmin } = useAuth();
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const [showProfile, setShowProfile] = useState(false);
  const [showMore, setShowMore] = useState(false);
  useEffect(() => {
    if (!showMore) return undefined;
    const onKey = (e) => e.key === 'Escape' && setShowMore(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showMore]);
  if (!user) return null;

  const name = profile?.display_name || user.displayName || user.email?.split('@')[0] || 'You';
  const photo = profile?.photoURL || user.photoURL;
  const extra = EXTRA.filter(l => !l.admin || isAdmin);
  const at = Math.max(0, [...MAIN, ...extra].findIndex(l => l.to === pathname));
  const link = ({ to, icon: Icon, label }) => (
    <NavLink key={to} to={to} end className="dock-link" onClick={() => setShowMore(false)}>
      {theme === 'enso' && to === '/' ? <TodayMark /> : <Icon size={23} aria-hidden="true" />}<span>{label}</span>
    </NavLink>
  );

  return (
    <>
      <nav className="dock" aria-label="Main">
        {theme === 'mastery' && <Lens />}
        {theme === 'enso' && <strong className="dock-brand">Habit<br />Mastery</strong>}
        <div className="dock-links">
          <i className="dock-sun" style={{ '--i': at, '--p': Math.min(at, 4) }} aria-hidden="true" />
          {MAIN.map(link)}
          <button type="button" className={`dock-link dock-more${at > 3 ? ' active' : ''}`} aria-expanded={showMore} onClick={() => setShowMore(!showMore)}>
            <Ellipsis size={23} aria-hidden="true" /><span>More</span>
          </button>
          <div className={`dock-extras${showMore ? ' open' : ''}`}>
            {extra.map(link)}
            <button type="button" className="dock-link dock-me" onClick={() => { setShowMore(false); setShowProfile(true); }}>
              <span className="avatar">{photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : [...name][0].toUpperCase()}</span>
              <span className="dock-name">{name}</span>
            </button>
          </div>
        </div>
      </nav>
      {showMore && <button type="button" className="dock-shade" aria-label="Close menu" onClick={() => setShowMore(false)} />}
      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}
    </>
  );
}
