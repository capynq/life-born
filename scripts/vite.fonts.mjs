import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'

/* A Vite config for a copy of the tree whose node_modules is a symlink (a builder's stage, a clean copy of the index). Without server.fs.allow for the real node_modules the pixel font is refused and falls back, and every screenshot is wrong.
   VROOT=<tree> VCACHE=<dir outside the repo> VPORT=<52xx> node_modules/.bin/vite --config scripts/vite.fonts.mjs */
const root = resolve(process.env.VROOT ?? '.')
export default {
  root,
  cacheDir: process.env.VCACHE,
  server: {
    port: Number(process.env.VPORT ?? 5290),
    strictPort: true,
    host: '127.0.0.1',
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
    fs: { allow: [root, realpathSync(resolve(root, 'node_modules'))] },
  },
  worker: { format: 'es' },
}
