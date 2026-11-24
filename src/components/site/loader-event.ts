/** Fired on window when the opening sequence ends (or right away when it does not play). Kept out of loader.tsx so
 *  that file exports only a component and stays a Fast Refresh boundary in dev (a constant export made every edit to
 *  it, and to hero.tsx, a full page reload). */
export const LOADER_DONE = "cortex:loaded";
