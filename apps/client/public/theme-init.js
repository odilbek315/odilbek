// Applies the stored theme and language before first paint (no flash). Self-hosted so a strict CSP (script-src 'self') allows it.
try {
  var t = localStorage.getItem('pa-theme');
  var dark = t === 'dark' || ((t === null || t === 'system') && matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {
  /* storage unavailable: fall back to the stylesheet default */
}
try {
  // Same key and values as src/i18n (LOCALE_STORAGE_KEY); the app re-applies it (and the navigator default) on load.
  var l = localStorage.getItem('pa-locale');
  if (l === 'en' || l === 'uz') document.documentElement.lang = l;
} catch (e) {
  /* storage unavailable: keep the lang attribute from index.html */
}
