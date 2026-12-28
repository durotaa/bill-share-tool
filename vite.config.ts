import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Puts the styles inside the page, so the first screen needs one request instead of two. */
const inlineStyles = (): Plugin => ({
  name: 'inline-styles',
  enforce: 'post',
  apply: 'build',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    if (page?.type !== 'asset') throw new Error('index.html is missing from the build')
    page.source = String(page.source).replace(/<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g, (_tag, file: string) => {
      const css = bundle[file]
      if (css?.type !== 'asset') throw new Error(`${file} is missing from the build`)
      delete bundle[file]
      return `<style>${String(css.source)}</style>`
    })
  },
})

export default defineConfig({ plugins: [react(), inlineStyles()] })
