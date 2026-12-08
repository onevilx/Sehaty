import { defineConfig } from 'vite'
import path from 'path'
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig(({ command }) => ({
  server: command === 'serve' ? {
    https: {
      key: readFileSync(new URL('../nginx/certs/selfsigned.key', import.meta.url)),
      cert: readFileSync(new URL('../nginx/certs/selfsigned.crt', import.meta.url)),
    },
  } : undefined,
  plugins: [
    figmaAssetResolver(),

    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {

      '@': path.resolve(__dirname, './src'),
    },

    dedupe: ['react', 'react-dom'],
  },

  assetsInclude: ['**/*.svg', '**/*.csv'],
}))

