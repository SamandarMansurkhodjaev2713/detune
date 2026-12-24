const reasons = new Set<string>();

/**
 * Under the menu and during the moment of zero the page stands where it stood. The wheel or the finger then
 * moves nothing, and nothing is saved up to be played back afterwards.
 */
export function still(why: string, on: boolean): void {
  if (on) reasons.add(why);
  else reasons.delete(why);
  document.documentElement.classList.toggle('fixed', reasons.size > 0);
}
