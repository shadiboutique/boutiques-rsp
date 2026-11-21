import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import dotenv from 'dotenv';

dotenv.config();

export default defineConfig(({ command }) => {
  return {
    base: command === 'build' ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'disable-hmr-websocket-connect',
        apply: 'serve',
        resolveId(id) {
          if (id === '/@vite-plugin-pwa/pwa-entry-point-loaded' || id === 'virtual:pwa-register') {
            return id;
          }
          return null;
        },
        load(id) {
          if (id === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
            return 'export default function registerDevSW() {}';
          }
          if (id === 'virtual:pwa-register') {
            return 'export function registerSW() { return async () => {}; }';
          }
          return null;
        },
        transform(code, id) {
          if (id.replace(/\\/g, '/').endsWith('vite/dist/client/client.mjs')) {
            return code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket connection disabled */'
              )
              .replace(
                'setupForwardConsoleHandler(transport, forwardConsole);',
                '/* Forward console disabled */'
              )
              .replace(
                'else throw new SendBeforeConnectError("send was called before connect");',
                'else return;'
              )
              .replace(
                'else throw new SendBeforeConnectError("invoke was called before connect");',
                'else return undefined;'
              );
          }
          return null;
        },
      },
      ...(command === 'build'
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              workbox: {
                maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
              },
              includeAssets: [
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: './',
                name: 'BOUTIQUE RSP – Bridal & Luxury Rentals',
                short_name: 'BoutiqueRSP',
                description: 'Pakistani Bridal and Partywear Rental & Sales Business Management System',
                theme_color: '#0B0B0B',
                background_color: '#0B0B0B',
                display: 'standalone',
                start_url: './',
                scope: './',
                icons: [
                  {
                    src: 'pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              devOptions: {
                enabled: false,
              },
            }),
          ]
        : []),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: false,
      ws: false as const,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

