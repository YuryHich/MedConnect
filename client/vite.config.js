import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// В разработке клиент ходит на тот же origin, а Vite проксирует API и Socket.IO на backend
const target = process.env.VITE_PROXY_TARGET || 'http://localhost:3000'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target, changeOrigin: true },
      '/socket.io': { target, ws: true, changeOrigin: true },
    },
  },
})
