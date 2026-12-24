const have = new Map<string, Promise<Blob>>();

/** One request for each file, however many ask for it: the page asks early, the scene when it needs it. */
export function bring(url: string): Promise<Blob> {
  const known = have.get(url);
  if (known) return known;
  const file = fetch(url).then((r) => {
    if (!r.ok) throw new Error(url);
    return r.blob();
  });
  have.set(url, file);
  // the next one to ask tries again
  file.catch(() => have.delete(url));
  return file;
}

/** What the first picture needs; the case is there as well when it is not seen from above. */
export const first = (base: string, small: boolean, above: boolean): string[] =>
  [small ? 'print-s.webp' : 'print.webp', 'ao-panel.webp', 'ao-floor.webp', 'd1.glb']
    .concat(above ? [] : ['d1-case.glb'])
    .map((name) => `${base}models/${name}`);
