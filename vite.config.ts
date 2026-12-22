import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Serves prebuilt Courier City ES modules/fonts from /courier-assets under /assets/*
      // in dev (bypassing Vite's /public transform guard) and copies them into dist/assets on build.
      {
        name: 'courier-city-assets',
        configureServer(server) {
          const courierAssetsDir = path.resolve(__dirname, 'courier-assets');
          const mimeTypes: Record<string, string> = {
            '.js': 'application/javascript; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.woff2': 'font/woff2',
            '.woff': 'font/woff',
            '.svg': 'image/svg+xml',
            '.png': 'image/png',
          };
          server.middlewares.use('/assets', (req, res, next) => {
            const urlPath = (req.url || '/').split('?')[0].replace(/^\/+/, '');
            if (!urlPath || urlPath.includes('..')) {
              return next();
            }
            const filePath = path.resolve(courierAssetsDir, urlPath);
            if (!filePath.startsWith(courierAssetsDir + path.sep) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
              return next();
            }
            const ext = path.extname(filePath).toLowerCase();
            res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            fs.createReadStream(filePath).pipe(res);
          });
        },
        apply: undefined,
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const courierAssetsDir = path.resolve(__dirname, 'courier-assets');
          const distAssets = path.resolve(distDir, 'assets');
          if (fs.existsSync(distDir) && fs.existsSync(courierAssetsDir)) {
            fs.cpSync(courierAssetsDir, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
