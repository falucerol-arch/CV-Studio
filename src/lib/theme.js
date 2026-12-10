export const THEME_STORAGE_KEY = 'cvstudio-dark';

export function readThemePreference(storage, systemDark = false) {
  try {
    const value = storage.getItem(THEME_STORAGE_KEY);
    if (value === 'true') return 'dark';
    if (value === 'false') return 'light';
  } catch { /* Browser storage may be blocked; the switch still works. */ }
  return systemDark ? 'dark' : 'light';
}

export function initialTheme() {
  let storage;
  try { storage = window.localStorage; } catch { /* Fall back to the OS. */ }
  return readThemePreference(storage, window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

export function applyTheme(mode) {
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
}
