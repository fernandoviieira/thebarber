import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  define: {
    __APP_RELEASE__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7)),
  },
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas em pacotes estáveis: mudam pouco entre deploys, então o navegador reaproveita o cache
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('@supabase')) return 'supabase';
          if (/[/]node_modules[/](react|react-dom|react-router|react-router-dom|scheduler)[/]/.test(id)) return 'react';
          if (id.includes('date-fns') || id.includes('react-datepicker')) return 'dates';
          return undefined;
        },
      },
    },
    minify: 'terser',
    terserOptions: {
      compress: {
        // remove logs de depuração, mas mantém console.error/warn (viram registros em client_errors)
        pure_funcs: ['console.log', 'console.info', 'console.debug'],
        drop_debugger: true,
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        name: 'BarbersPro',
        short_name: 'BarbersPro',
        description: 'Agenda online, caixa, comissões e clientes da sua barbearia.',
        lang: 'pt-BR',
        dir: 'ltr',
        categories: ['business', 'productivity'],
        theme_color: '#09090b',
        background_color: '#09090b',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    }
  }
});
