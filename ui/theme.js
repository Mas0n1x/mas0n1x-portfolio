/*
 * Mas0n1x Portfolio
 * Copyright (c) 2024-2026 DEV Mas0n1x.
 * Alle Rechte vorbehalten.
 */
// Wird im <head> geladen, damit die Seite nicht erst hell aufblitzt. Ohne Wahl gilt das System.
(() => {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const stored = () => localStorage.getItem('theme');
  const apply = () => { root.dataset.theme = stored() || (system.matches ? 'dark' : 'light'); };
  apply();
  system.addEventListener('change', apply);
  window.toggleTheme = () => {
    localStorage.setItem('theme', root.dataset.theme === 'dark' ? 'light' : 'dark');
    apply();
  };
})();
