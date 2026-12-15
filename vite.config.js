import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));

/** Where the guide lives in the repository, and where the site serves it. */
export const GUIDE_FILE = 'Coral-Spectroscope-Complete-Player-Guide.pdf';
export const GUIDE_SOURCE = path.join(root, 'docs', 'player-guide', GUIDE_FILE);
export const GUIDE_URL_PATH = `player-guide/${GUIDE_FILE}`;

/**
 * Publish the player guide PDF with the game.
 *
 * The PDF is committed once, under docs/player-guide/, so the README and
 * GitHub can link to it. Rather than keeping a second copy in public/, this
 * plugin serves that one file during development and emits it into the
 * bundle at build time, so the deployed site and the repository can never
 * drift apart.
 */
function playerGuide() {
  return {
    name: 'coral-player-guide',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (!url.endsWith(`/${GUIDE_URL_PATH}`) && url !== `/${GUIDE_URL_PATH}`) return next();
        if (!fs.existsSync(GUIDE_SOURCE)) {
          res.statusCode = 404;
          res.end('Player guide PDF has not been built yet — run: npm run guide');
          return;
        }
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${GUIDE_FILE}"`);
        fs.createReadStream(GUIDE_SOURCE).pipe(res);
      });
    },
    generateBundle() {
      if (!fs.existsSync(GUIDE_SOURCE)) {
        this.warn(
          `player guide PDF not found at ${GUIDE_SOURCE} — the site will ship without it. ` +
            'Run `npm run guide` to build it.',
        );
        return;
      }
      this.emitFile({
        type: 'asset',
        fileName: GUIDE_URL_PATH,
        source: fs.readFileSync(GUIDE_SOURCE),
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [playerGuide()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2020',
    sourcemap: false,
  },
  server: {
    port: 5173,
    open: false,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
