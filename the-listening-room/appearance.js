'use strict';

(() => {
  const preferenceKey = 'listening-room-appearance';
  const darkMode = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let preference = 'system';

  try {
    const saved = localStorage.getItem(preferenceKey);
    if (saved === 'light' || saved === 'dark') preference = saved;
  } catch {
    // The system preference also works when browser storage is unavailable.
  }

  function applyAppearance() {
    const dark = preference === 'dark' || (preference === 'system' && darkMode.matches);
    root.dataset.appearance = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content = dark ? '#151517' : '#f6f6f4';
  }

  applyAppearance();
  darkMode.addEventListener('change', applyAppearance);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('appearance');
    select.value = preference;
    select.addEventListener('change', () => {
      preference = select.value;
      applyAppearance();
      try {
        localStorage.setItem(preferenceKey, preference);
      } catch {
        // Keep the selected appearance for the current page.
      }
    });
  }, { once: true });
})();
