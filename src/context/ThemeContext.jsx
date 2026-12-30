import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { userApi } from '../api';

const ThemeContext = createContext(null);

// Each theme is a sky. The ids are stored on accounts, so they stay as they are.
export const THEMES = [
  { id: 'mastery', name: 'Dawn', ground: '#0d2329', sky: 'linear-gradient(#146070 30%, #e97c59 75%, #ffd48a)', sun: '#ffc95c' },
  { id: 'gold', name: 'Noon', ground: '#f1f5ec', sky: 'linear-gradient(#0f69a4 20%, #58b4e4 70%, #fff0b8)', sun: '#ffd042' },
  { id: 'cyber', name: 'Dusk', ground: '#26101f', sky: 'linear-gradient(#641f58 25%, #f56f86 75%, #ffcaa0)', sun: '#ffb59c' },
  { id: 'toxic', name: 'Forest', ground: '#10241a', sky: 'linear-gradient(#11504a 25%, #6cab66 75%, #f5ea94)', sun: '#f7ee86' },
  { id: 'oceanic', name: 'Moon', ground: '#0c1224', sky: 'linear-gradient(#1a2f70 25%, #5d80d2 80%, #d3e2ff)', sun: '#f6f1da' }
];

export function ThemeProvider({ children }) {
  const { user, profile, patchProfile } = useAuth();
  const [picked, setPicked] = useState(null);
  const theme = (user && (picked || profile?.theme)) || 'mastery';

  useEffect(() => {
    document.body.className = `theme-${theme}`;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMES.find(t => t.id === theme)?.ground);
  }, [theme]);

  const setTheme = async (next) => {
    setPicked(next);
    try {
      await userApi.updateTheme(user.uid, next);
      patchProfile({ theme: next });
    } catch {
      // Still applies on this device until the page is closed
    }
  };

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
