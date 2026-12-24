/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Berkas pendukung PDF.js, diunduh browser hanya jika sebuah PDF membutuhkannya.
    viteStaticCopy({
      targets: ['cmaps', 'standard_fonts', 'wasm'].map((dir) => ({
        src: `node_modules/pdfjs-dist/${dir}/*`,
        dest: `pdfjs/${dir}`,
        rename: { stripBase: true },
      })),
    }),
  ],
  define: { __DEMO__: JSON.stringify(process.env.DEMO_MODE === 'true') },
  resolve: {
    // "@/..." = folder src, contoh: import { Button } from '@/components/ui/button'
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5177,
    strictPort: true,
    // Saat development, request /api diteruskan ke backend NestJS di port 3003
    // (test end-to-end memakai backend lain lewat API_PROXY_TARGET).
    proxy: { '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:3003' },
  },
  build: {
    rolldownOptions: {
      output: {
        // React dipisah sendiri agar cache browser tetap berlaku walau kode aplikasi berubah.
        // Library lain (Motion, GSAP, Radix, React Flow) dibiarkan dipecah otomatis mengikuti halaman yang memakainya:
        // jika dipaksa jadi satu kelompok, semuanya ikut dimuat di halaman login (Lighthouse: TBT tinggi).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/, priority: 30 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test-setup.ts',
    testTimeout: 40_000,
    // Setengah inti prosesor: di laptop yang sedang menjalankan server, test yang berebut CPU bisa kehabisan waktu.
    maxWorkers: '50%',
  },
});
