import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vite = the dev server + build tool. Plugins teach it about React (JSX) and Tailwind.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true, // fail instead of silently switching ports (CORS is configured for 5173)
  },
  test: {
    environment: 'jsdom', // a fake browser DOM so React components can render in tests
    globals: true,
    setupFiles: './src/test/setup.js',
  },
})
