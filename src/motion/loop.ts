/** Returns true while it has something to do. */
type Task = (dt: number, now: number) => boolean;

/** One frame loop for the page. It stops by itself when no task has anything left to do. */
class Loop {
  private readonly tasks: Task[] = [];
  private id = 0;
  private last = 0;
  private late = false;

  add(task: Task): void {
    this.tasks.push(task);
    this.wake();
  }

  wake(): void {
    // the guard is the point: two requests in one frame would double every frame after it
    if (this.id || document.hidden) return;
    this.last = 0;
    this.id = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    // one late frame must not throw things forward, but a machine that is always late has to keep the time
    const took = this.last ? (now - this.last) / 1000 : 1 / 60;
    const dt = Math.min(this.late ? 0.25 : 0.05, took);
    this.late = took > 0.05;
    this.last = now;
    let busy = false;
    for (const t of this.tasks) busy = t(dt, now) || busy;
    this.id = busy && !document.hidden ? requestAnimationFrame(this.tick) : 0;
  };
}
export const loop = new Loop();
document.addEventListener('visibilitychange', () => {
  loop.wake();
});
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const tall = matchMedia('(max-aspect-ratio: 4/5), (max-width: 760px)');
/** A tablet held upright: as wide as a page, so it is not staged like a phone. */
export const page = matchMedia('(max-aspect-ratio: 4/5) and (min-width: 700px)');
/** A phone on its side. */
export const low = matchMedia('(max-height: 460px) and (min-aspect-ratio: 4/5)');
export const smooth = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * k * (k * (6 * k - 15) + 10);
};
