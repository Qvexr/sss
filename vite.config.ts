import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copy root-level image files into dist/ so root-relative URLs like
      // "/cover_monsoon_goa_1797699900321.jpg" resolve in production builds.
      {
        name: 'copy-root-images',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = path.resolve(__dirname);
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
            if (!entry.isFile()) continue;
            if (!/\.(jpe?g|png|webp|gif|avif|ico|svg)$/i.test(entry.name)) continue;
            fs.copyFileSync(path.join(rootDir, entry.name), path.join(distDir, entry.name));
          }
        },
      },
    ],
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
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
