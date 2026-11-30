import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  base: './',
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const moduleId = id.replace(/\\/g, '/')
          if (moduleId.includes('/node_modules/@supabase/')) return 'supabase'
          if (/\/src\/[^/]+\.js$/.test(moduleId) && !moduleId.endsWith('/src/main.js')) {
            return 'app-features'
          }
        },
      },
    },
  },
})
