import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

interface PreferencesContextValue {
  hiddenValues: boolean;
  toggleHiddenValues: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: PropsWithChildren) {
  const [hiddenValues, setHiddenValues] = useState(
    () => localStorage.getItem('orbe:hidden-values') === 'true',
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('orbe:theme') === 'dark' ? 'dark' : 'light',
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('orbe:theme', theme);
  }, [theme]);

  return (
    <PreferencesContext.Provider
      value={{
        hiddenValues,
        toggleHiddenValues: () =>
          setHiddenValues((current) => {
            localStorage.setItem('orbe:hidden-values', String(!current));
            return !current;
          }),
        theme,
        toggleTheme: () => setTheme((current) => (current === 'light' ? 'dark' : 'light')),
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences deve estar dentro de PreferencesProvider.');
  return context;
}
