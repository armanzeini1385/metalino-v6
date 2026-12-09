import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // در توسعه و پیش‌نمایش، تابع لبه هم‌مبدأ سرو می‌شود تا مرورگر درگیر CORS نشود.
  const supabaseUrl = (env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
  const aiProxy = supabaseUrl
    ? { '/functions/v1/ai-gateway': { target: supabaseUrl, changeOrigin: true } }
    : undefined
  return {
    base: './',
    plugins: [tailwindcss()],
    server: { proxy: aiProxy },
    preview: { proxy: aiProxy },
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
  }
})
