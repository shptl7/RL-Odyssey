export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function behavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: behavior() });
}

export function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: behavior(), block: 'start' });
}
