/** Storage may be missing or forbidden; the page then simply forgets. */
export const recall = <T>(key: string): T | null => {
  try {
    const v = localStorage.getItem(`d1-${key}`);
    return v === null ? null : (JSON.parse(v) as T);
  } catch {
    return null;
  }
};
export const keep = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(`d1-${key}`, JSON.stringify(value));
  } catch {
    /* nothing to do: the visit goes on without memory */
  }
};
/** True once per tab. */
export const firstTime = (key: string): boolean => {
  try {
    if (sessionStorage.getItem(`d1-${key}`)) return false;
    sessionStorage.setItem(`d1-${key}`, '1');
  } catch {
    /* no storage: treat every visit as the first */
  }
  return true;
};
