import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { userApi } from '../api';

const ThemeContext = createContext(null);

// `font` is downloaded only when its theme is in use
export const THEMES = [
  { id: 'mastery', name: 'Indigo', color: '#6366f1' },
  { id: 'cyber', name: 'Rose', color: '#f472b6', font: 'Playfair+Display:wght@400;700' },
  { id: 'gold', name: 'Gold', color: '#d4af37', font: 'Cinzel:wght@400;700' },
  { id: 'toxic', name: 'Emerald', color: '#39ff14', font: 'JetBrains+Mono:wght@400;700' },
  { id: 'oceanic', name: 'Ocean', color: '#0ea5e9', font: 'Montserrat:wght@400;700' }
];

export function ThemeProvider({ children }) {
  const { user, profile, patchProfile } = useAuth();
  const [picked, setPicked] = useState(null);
  const theme = (user && (picked || profile?.theme)) || 'mastery';

  useEffect(() => {
    document.body.className = `theme-${theme}`;
    const font = THEMES.find(t => t.id === theme)?.font;
    if (font && !document.getElementById(`font-${theme}`)) {
      const link = Object.assign(document.createElement('link'), {
        id: `font-${theme}`, rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${font}&display=swap`
      });
      document.head.append(link);
    }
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
