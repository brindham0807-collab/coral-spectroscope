/**
 * Where the player guide PDF lives, resolved against whatever path the game
 * is actually served from.
 *
 * The site is built with Vite's `base: './'`, so it works from a domain root
 * and from a project subpath (GitHub Pages serves it under
 * /coral-spectroscope/). Resolving against `document.baseURI` keeps the link
 * correct in both, and in the dev server, without hard-coding either.
 */

export const GUIDE_FILE = 'Coral-Spectroscope-Complete-Player-Guide.pdf';

export function guideUrl() {
  try {
    return new URL(`player-guide/${GUIDE_FILE}`, document.baseURI).href;
  } catch {
    return `player-guide/${GUIDE_FILE}`;
  }
}
