import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { userApi } from '../api';
import { prepareBrushes } from '../enso/brush';

const ThemeContext = createContext(null);

// The ids are stored on accounts and checked by the server, so they stay as they are.
// mastery: Meadow, oceanic: Moon, enso: Enso
export const THEMES = [
  { id: 'mastery', name: 'Meadow', text: 'Every habit you finish blooms', bar: '#1660b4' },
  { id: 'oceanic', name: 'Moon', text: 'The moon rises as you go', bar: '#0c1224' },
  { id: 'enso', name: 'Enso', text: 'One brush stroke a day', bar: '#0c0b0a' }
];
const RETIRED = { cyber: 'oceanic', toxic: 'oceanic' }; // earlier dark themes; everything else becomes Meadow
const current = (id) => THEMES.find(t => t.id === (RETIRED[id] || id))?.id || 'mastery';

// Remembered on the device, so the app opens in the right theme before the account has loaded
const KEY = 'hm:theme';
const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export function ThemeProvider({ children }) {
  const { user, profile, loading, patchProfile } = useAuth();
  const [picked, setPicked] = useState(null);
  const theme = current((user && (picked || profile?.theme)) || remembered());

  const known = Boolean(remembered() || profile || (!loading && !user)); // on a new device it is a guess until the account has loaded

  useEffect(() => {
    if (!known) return;
    if (theme === 'enso') prepareBrushes();
    document.body.className = `theme-${theme}`;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMES.find(t => t.id === theme).bar);
    try { localStorage.setItem(KEY, theme); } catch { /* chosen again after sign-in */ }
  }, [theme, known]);

  const setTheme = async (next) => {
    setPicked(next);
    try {
      await userApi.updateTheme(user.uid, next);
      patchProfile({ theme: next });
    } catch {
      // Still applies on this device until the page is closed
    }
  };

  return <ThemeContext.Provider value={{ theme, known, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
