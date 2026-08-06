import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // В dev ходим на Encar напрямую; в prod — serverless-функция (VITE_ENCAR_PROXY)
      '/api/encar': {
        target: 'https://api.encar.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/encar/, ''),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
          Referer: 'https://fem.encar.com/',
        },
      },
    },
  },
})
