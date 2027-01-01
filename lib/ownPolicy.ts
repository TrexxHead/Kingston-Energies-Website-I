/**
 * Pages that need a wider security policy than the rest of the site (Google and
 * Apple maps, location). next.config.js sends it for these exact paths, and
 * tests/ownPolicy.test.ts keeps the two lists the same.
 *
 * A browser keeps the policy of the page it first loaded, so arriving here by an
 * in-app link would leave the maps blocked. These pages must be loaded in full.
 */
export const OWN_POLICY_PATHS = ['/energy-map', '/solar']

const clean = (path: string) => path.replace(/(.)\/+$/, '$1')

/** True when the page at `path` can't work under the policy of the page the browser loaded. */
export function needsFullLoad(path: string, loadedPath: string): boolean {
  const p = clean(path)
  return OWN_POLICY_PATHS.includes(p) && p !== clean(loadedPath)
}
