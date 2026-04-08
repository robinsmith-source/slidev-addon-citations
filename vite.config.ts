import { defineConfig } from 'vite'

export default defineConfig({
  optimizeDeps: {
    include: [
      '@citation-js/core',
      '@citation-js/plugin-bibtex',
      '@citation-js/plugin-csl',
      '@citation-js/plugin-doi',
    ],
  },
})
