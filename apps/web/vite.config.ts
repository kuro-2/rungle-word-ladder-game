import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  envDir: '../..',
  server: { host: true, port: 5173, strictPort: true },
  preview: { host: true, port: 5173, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['icon.svg', 'icon-192.png'],
      manifest: {
        name: 'Rungle',
        short_name: 'Rungle',
        description: 'Swap one letter at a time and climb to the word.',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FFCB2E',
        theme_color: '#FFCB2E',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg}', 'assets/*-latin-[5-8]00-normal-*.woff2'],
        navigateFallback: '/index.html',
        // One dictionary per word length, kept on the phone after its first use.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/dict/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'dict', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
});
