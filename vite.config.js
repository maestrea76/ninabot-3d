import { createReadStream, cpSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { defineConfig } from 'vite'

const MIME = {
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}

function repoAssets() {
  const prefixes = ['/models/', '/assets/']

  return {
    name: 'ninabot-repo-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const raw = decodeURIComponent((req.url || '').split('?')[0])
        const url = raw.replace(/^\/ninabot-3d/, '') || '/'
        if (!prefixes.some((prefix) => url.startsWith(prefix))) return next()
        const file = join(process.cwd(), url)
        if (!existsSync(file) || !statSync(file).isFile()) return next()
        res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-cache')
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      mkdirSync('dist/models', { recursive: true })
      mkdirSync('dist/assets', { recursive: true })
      cpSync('models', 'dist/models', { recursive: true })
      cpSync('assets', 'dist/assets', {
        recursive: true,
        filter: (source) => {
          if (!source.includes(`${join('assets', 'renders')}`)) return true
          if (source.endsWith('.png') && !source.endsWith('og.png')) return false
          return true
        },
      })
    },
  }
}

export default defineConfig({
  base: '/ninabot-3d/',
  plugins: [repoAssets()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three'
        },
      },
    },
  },
})
