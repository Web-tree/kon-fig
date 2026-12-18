import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

// The release build sets CDN_ORIGIN to the release's CDN prefix: the pod
// serves no static files, so every asset URL must point there.
const cdnOrigin = process.env.CDN_ORIGIN || ''

export default defineConfig({
  base: cdnOrigin ? `${cdnOrigin}/` : '/',
  plugins: [tanstackStart(), viteReact()],
})
