import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { CalendarDays, ChartLine, CircleCheckBig, Layers, Menu, NotebookPen, Settings2, Shield, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ProfileModal from './ProfileModal';

// `main` links sit in the phone's bottom bar; the rest are under More
const LINKS = [
  { to: '/', icon: CircleCheckBig, label: 'Today', main: true },
  { to: '/monthly', icon: CalendarDays, label: 'Calendar', main: true },
  { to: '/progress', icon: Trophy, label: 'Progress', main: true },
  { to: '/manage', icon: Settings2, label: 'Habits', main: true },
  { to: '/analytics', icon: ChartLine, label: 'Insights' },
  { to: '/notes', icon: NotebookPen, label: 'Notes' },
  { to: '/profiles', icon: Layers, label: 'Profiles' },
  { to: '/admin', icon: Shield, label: 'Admin', admin: true }
];

export default function NavBar() {
  const { user, profile, isAdmin } = useAuth();
  const [showProfile, setShowProfile] = useState(false);
  const [showMore, setShowMore] = useState(false);
  if (!user) return null;

  const name = profile?.display_name || user.displayName || user.email?.split('@')[0] || 'You';
  const photo = profile?.photoURL || user.photoURL;

  return (
    <>
      <nav className="navbar" aria-label="Main">
        <div className="nav-brand">Habit Mastery</div>
        <div className={`nav-links${showMore ? ' show-more' : ''}`}>
          {LINKS.filter(l => !l.admin || isAdmin).map(({ to, icon: Icon, label, main }) => (
            <NavLink key={to} to={to} end={to === '/'} className={`nav-link${main ? '' : ' nav-extra'}`} onClick={() => setShowMore(false)}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
          <button type="button" className="nav-link nav-more" aria-expanded={showMore} onClick={() => setShowMore(!showMore)}>
            <Menu size={20} aria-hidden="true" /><span>More</span>
          </button>
          <button type="button" className="nav-profile nav-extra" onClick={() => { setShowMore(false); setShowProfile(true); }}>
            <span className="nav-avatar">{photo ? <img src={photo} alt="" referrerPolicy="no-referrer" /> : name[0].toUpperCase()}</span>
            <span className="nav-profile-name">{name}</span>
          </button>
        </div>
      </nav>
      {showMore && <button type="button" className="nav-backdrop" aria-label="Close menu" onClick={() => setShowMore(false)} />}
      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}
    </>
  );
}
