import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * Dua mode build:
 *  - biasa (`npm run build`)            -> dist/ (ES Modules, perlu server statis)
 *  - mandiri (`npm run build:standalone`) -> PLAY_ATHAROL.html: SATU berkas dengan Three.js, CSS, dan game
 *    tertanam (script klasik, bukan module), sehingga bisa dibuka dengan klik dua kali (file://), tanpa server.
 */
function inlineEverything(outDir, target) {
  return {
    name: 'atharol-inline-everything',
    apply: 'build',
    closeBundle() {
      const dir = path.resolve(outDir);
      const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
      const read = (rel) => fs.readFileSync(path.join(dir, rel.replace(/^\.\//, '')), 'utf8');
      const css = [...html.matchAll(/<link[^>]+href="([^"]+\.css)"[^>]*>/g)].map((m) => read(m[1])).join('\n');
      const js = [...html.matchAll(/<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/g)].map((m) => read(m[1])).join('\n');
      let out = html
        .replace(/<script[^>]+src="[^"]+\.js"[^>]*><\/script>/g, '')
        .replace(/<link[^>]+rel="modulepreload"[^>]*>/g, '')
        .replace(/<link[^>]+href="[^"]+\.css"[^>]*>/g, `<style>\n${css}\n</style>`);
      out = out.replace('</body>', () => `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>\n</body>`);
      fs.writeFileSync(path.resolve(target), out);
      fs.rmSync(dir, { recursive: true, force: true });
      console.log(`[standalone] ${target} (${(out.length / 1024).toFixed(0)} KB)`);
    },
  };
}

export default defineConfig(({ mode }) => {
  if (mode === 'standalone') {
    return {
      base: './',
      plugins: [inlineEverything('.standalone-tmp', 'PLAY_ATHAROL.html')],
      build: {
        outDir: '.standalone-tmp',
        emptyOutDir: true,
        modulePreload: false,
        cssCodeSplit: false,
        chunkSizeWarningLimit: 2000,
        rollupOptions: { output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'app.js' } },
      },
    };
  }
  return {
    base: './',
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 900,
      rollupOptions: { output: { manualChunks: { three: ['three'] } } },
    },
    server: { port: 5173, host: true },
    preview: { port: 4173, host: true },
  };
});
