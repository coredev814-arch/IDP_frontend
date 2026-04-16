import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/pdf': {
        target: 'http://localhost:8001',
        changeOrigin: true,
        timeout: 3600000,      // 10 minutes — large PDFs take time
      },
    },
  },
})
