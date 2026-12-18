// Applies the stored theme before first paint (no flash). Self-hosted so a strict CSP (script-src 'self') allows it.
try {
  var t = localStorage.getItem('pa-theme');
  var dark = t === 'dark' || ((t === null || t === 'system') && matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {
  /* storage unavailable: fall back to the stylesheet default */
}
