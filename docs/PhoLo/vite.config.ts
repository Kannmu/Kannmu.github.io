import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

// Auto ads use the publisher ID; the site owner controls placement in AdSense.
const adsense: Plugin = {
  name: 'kannmu-adsense',
  apply: 'build',
  transformIndexHtml() {
    return [{
      tag: 'script',
      attrs: {
        async: true,
        src: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7629675373716127',
        crossorigin: 'anonymous',
      },
      injectTo: 'head',
    }]
  },
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: env.VITE_BASE_PATH || './',
    plugins: [vue(), adsense],
    worker: { format: 'es' },
  }
})
