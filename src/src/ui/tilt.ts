const TARGETS = '.menu-card, .panel, .hero, .preview, .seg-btn, .livery, .btn';
const MAX_DEG = 10;

/** Leans whatever is under the mouse or finger towards it. */
export function attachTilt(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let current: HTMLElement | null = null;

  const reset = (): void => {
    current?.classList.remove('tilt');
    current = null;
  };

  const move = (e: PointerEvent): void => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>(TARGETS) : null;
    if (el !== current) reset();
    if (!el) return;
    current = el;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    // Big panels lean less than small buttons, or their edges would swing too far.
    const max = Math.min(MAX_DEG, 2400 / Math.max(r.width, r.height));
    el.style.setProperty('--rx', `${-y * max}deg`);
    el.style.setProperty('--ry', `${x * max}deg`);
    el.style.setProperty('--mx', `${(x + 0.5) * 100}%`);
    el.style.setProperty('--my', `${(y + 0.5) * 100}%`);
    el.classList.add('tilt');
  };

  document.addEventListener('pointermove', move);
  document.addEventListener('pointerdown', move);
  document.addEventListener('pointercancel', reset);
  document.addEventListener('pointerleave', reset);
  document.addEventListener('pointerup', (e) => e.pointerType !== 'mouse' && reset());
}
