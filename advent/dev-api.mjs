// Vite plugin serving GET /api/advent/state locally (dev server and `vite preview`),
// backed by the exact same handler as the Cloud Function. DEV ONLY defaults:
// secret falls back to the fixed dev secret and mode to "beta" (all 25 days open).
import { createRequire } from 'node:module';
import { createReadStream, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEV_SERVER_SECRET } from '../scripts/advent-vault-lib.mjs';

const require = createRequire(import.meta.url);
const STATE_PATH = '/api/advent/state';

export function adventDevApi() {
  const { handleAdventState } = require('../functions/advent.js');
  // The dev vault (encrypted with the public DEV key) lives outside public/, so it can never be deployed.
  const devVault = fileURLToPath(new URL('./dev-vault/', import.meta.url));
  const middleware = (req, res, next) => {
    const pathname = String(req.url || '').split('?')[0];
    const m = /^\/advent\/vault\/([0-9a-f]{32}\.(?:idx|bin))$/.exec(pathname);
    if (m && existsSync(devVault + m[1])) {
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      createReadStream(devVault + m[1]).pipe(res);
      return;
    }
    if (pathname !== STATE_PATH) return next();
    handleAdventState(req, res, {
      ADVENT_SERVER_SECRET: process.env.ADVENT_SERVER_SECRET || DEV_SERVER_SECRET,
      ADVENT_MODE: process.env.ADVENT_MODE || 'beta',
    });
  };
  return {
    name: 'dlphn-advent-dev-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
