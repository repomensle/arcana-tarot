import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const VIRTUAL_ID = 'virtual:tarot-artworks';
const RESOLVED_VIRTUAL_ID = '\0' + VIRTUAL_ID;
const IMAGE_EXT_RE = /\.(webp|png|jpe?g|avif)$/i;

/**
 * Automatically scans public/cards/ at dev and build time so dropping in
 * batch-generated tarot images works with zero config and zero 404 console noise.
 */
function tarotArtworkManifestPlugin(): Plugin {
  let cardsDir = '';
  let baseUrl = './';

  function scanCards(): Record<string, string> {
    if (!cardsDir || !fs.existsSync(cardsDir)) return {};
    const map: Record<string, string> = {};
    for (const entry of fs.readdirSync(cardsDir)) {
      if (!IMAGE_EXT_RE.test(entry)) continue;
      const stem = entry.replace(IMAGE_EXT_RE, '').toLowerCase();
      map[stem] = `${baseUrl}cards/${entry}`;
    }
    return map;
  }

  return {
    name: 'tarot-artwork-manifest',
    configResolved(config) {
      cardsDir = path.resolve(config.publicDir, 'cards');
      const rawBase = config.base || './';
      baseUrl = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_VIRTUAL_ID;
      return null;
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_ID) return null;
      const files = scanCards();
      return `export const AVAILABLE_ARTWORKS = ${JSON.stringify(files)};`;
    },
    configureServer(server) {
      if (!cardsDir) return;
      server.watcher.add(cardsDir);
      const handleFsChange = (filePath: string) => {
        if (filePath.startsWith(cardsDir)) {
          const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ID);
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
            server.ws.send({ type: 'full-reload' });
          }
        }
      };
      server.watcher.on('add', handleFsChange);
      server.watcher.on('unlink', handleFsChange);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), tarotArtworkManifestPlugin()],
  server: {
    allowedHosts: true,
  },
});
