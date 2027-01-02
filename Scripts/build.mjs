import { build as esbuild } from 'esbuild';
import { build as vite } from 'vite';
import { readFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
await vite();
await esbuild({ entryPoints: { main: 'Desktop/main.ts', preload: 'Desktop/preload.ts', tiktokPreload: 'Desktop/tiktokPreload.ts', server: 'Desktop/server.ts' }, outdir: 'dist/desktop', bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'bufferutil', 'utf-8-validate'], outExtension: { '.js': '.cjs' }, define: { __VERSION__: JSON.stringify(version) }, legalComments: 'none', logLevel: 'warning' });
