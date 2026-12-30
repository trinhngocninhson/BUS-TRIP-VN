import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
export default defineConfig({ base: './', plugins: [react()], build: { outDir: 'dist/web', emptyOutDir: true, target: 'chrome130', chunkSizeWarningLimit: 2000, rollupOptions: { input: { game: resolve(import.meta.dirname, 'Game/index.html'), admin: resolve(import.meta.dirname, 'Admin/index.html') } } }, test: { include: ['*/tests/**/*.test.ts'] } } as Parameters<typeof defineConfig>[0]);
