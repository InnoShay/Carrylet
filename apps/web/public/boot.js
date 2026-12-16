// Covers the home page until its loader is drawn: first visit of a session, motion allowed.
try {
  if (
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    sessionStorage.getItem('carrylet.boot') !== 'true'
  )
    document.documentElement.classList.add('boot-cover');
} catch {
  // Storage is blocked: the page is shown at once.
}
