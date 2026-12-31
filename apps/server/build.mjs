// Bundles the server and copies what it reads at start: word lists and migrations.
import { build } from 'esbuild';
import fs from 'node:fs';
const here = (p) => new URL(p, import.meta.url);
fs.rmSync(here('dist/'), { recursive: true, force: true });
await build({
  entryPoints: ['src/index.ts'], outdir: 'dist', bundle: true, platform: 'node', format: 'esm', target: 'node22', sourcemap: true,
  // Our own shared package is TypeScript, so it goes in the bundle. Everything else stays in node_modules.
  plugins: [{ name: 'external', setup: (b) => b.onResolve({ filter: /^[^./]/ }, (a) => (a.kind === 'entry-point' || a.path.startsWith('@rungle/') || /^[A-Za-z]:[\\/]/.test(a.path) ? undefined : { path: a.path, external: true })) }],
});
fs.cpSync(here('src/db/migrations/'), here('dist/migrations/'), { recursive: true });
fs.cpSync(here('../web/public/dict/'), here('dist/dict/'), { recursive: true });
console.log('Server built');
