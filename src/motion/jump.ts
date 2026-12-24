import { calm } from './loop';

/**
 * End and Home cross the whole page. A browser slides through everything in between; here the page is at the
 * other end in the same frame, and the director rolls the new picture over the old one.
 */
export function jumps(): void {
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.shiftKey || calm.matches) return;
    const end = e.key === 'End' || (e.metaKey && e.key === 'ArrowDown');
    if (!end && e.key !== 'Home' && !(e.metaKey && e.key === 'ArrowUp')) return;
    if (e.metaKey && !e.key.startsWith('Arrow')) return;
    const on = e.target instanceof Element ? e.target : null;
    if (on?.closest('input, select, textarea, dialog, [role=slider]')) return;
    e.preventDefault();
    scrollTo({ top: end ? document.documentElement.scrollHeight : 0, behavior: 'instant' });
  });
}
