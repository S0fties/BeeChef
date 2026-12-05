import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

function pwaPrecachePlugin() {
  let outDir = 'dist'
  return {
    name: 'beechef-pwa-precache',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir || 'dist')
    },
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js')
      if (!fs.existsSync(swPath)) return

      const collectFiles = (dir, base = dir) => {
        const collected = []
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name)
          if (entry.isDirectory()) {
            collected.push(...collectFiles(full, base))
          } else {
            const rel = path.relative(base, full).split(path.sep).join('/')
            if (
              rel === 'index.html' ||
              rel === 'manifest.webmanifest' ||
              rel === 'favicon.svg' ||
              rel.startsWith('icons/') ||
              (rel.startsWith('assets/') && (rel.endsWith('.js') || rel.endsWith('.css')))
            ) {
              collected.push({ rel, full })
            }
          }
        }
        return collected
      }

      const files = collectFiles(outDir).sort((a, b) => a.rel.localeCompare(b.rel))
      const hash = crypto.createHash('sha256')
      for (const file of files) {
        hash.update(file.rel)
        hash.update(fs.readFileSync(file.full))
      }
      const version = `beechef-shell-${hash.digest('hex').slice(0, 10)}`
      const precacheUrls = Array.from(new Set(['/', ...files.map((f) => `/${f.rel}`)]))

      const source = fs.readFileSync(swPath, 'utf8')
      const updated = source
        .replace(/const CACHE_VERSION = ['"][^'"]+['"]/, `const CACHE_VERSION = '${version}'`)
        .replace(
          /const PRECACHE_URLS = \[[\s\S]*?\]/,
          `const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)}`,
        )
      fs.writeFileSync(swPath, updated, 'utf8')
    },
  }
}

// '/api' (not '/api/v1') so the recipe routes under /api/recipes are proxied too.
const apiProxy = {
  '/api': {
    target: 'http://localhost:8000',
    changeOrigin: true,
  },
  '/uploads': {
    target: 'http://localhost:8000',
    changeOrigin: true,
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), pwaPrecachePlugin()],
  server: {
    proxy: apiProxy,
  },
  preview: {
    proxy: apiProxy,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './tests/setup.js',
    restoreMocks: true,
  },
})
