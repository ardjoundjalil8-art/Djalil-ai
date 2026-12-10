import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    // Vercel serves files placed in /public through its CDN.
    // Disable Vite's source public directory because /public is the build output.
    publicDir: false,
    build: {
      outDir: 'public',
      emptyOutDir: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      // Keep generated assets referenced by root-relative /src/assets URLs.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const outputDir = path.resolve(__dirname, 'public');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const outputAssets = path.resolve(outputDir, 'src/assets');
          if (fs.existsSync(outputDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, outputAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
