import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { defineConfig } from 'vite';

// `파일.js?bundle` 로 부르면 그 파일과 딸린 파일을 한 덩어리 글자로 준다. 소리 전용 스레드 코드를 따로 내려받지 않고 넣으려고 쓴다
const bundleText = {
  name: 'bundle-text', enforce: 'pre',
  resolveId(id, from) { return id.endsWith('?bundle') ? `${path.resolve(path.dirname(from), id.slice(0, -7))}?bundle` : null; },
  async load(id) {
    if (!id.endsWith('?bundle')) return null;
    const r = await build({ entryPoints: [id.slice(0, -7)], bundle: true, write: false, minify: true, format: 'iife', target: 'es2022', metafile: true });
    for (const f of Object.keys(r.metafile.inputs)) this.addWatchFile(path.resolve(f));
    return `export default ${JSON.stringify(r.outputFiles[0].text)}`;
  },
};

// 빌드 결과를 더블클릭으로 열리는 HTML 하나로 묶는다
const oneFile = {
  name: 'one-file', enforce: 'post', apply: 'build',
  generateBundle(_, out) {
    const html = Object.values(out).find((f) => f.fileName.endsWith('.html')); let text = html.source;
    for (const f of Object.values(out)) {
      if (f.type === 'chunk') { text = text.replace(new RegExp(`<script type="module"[^>]*src="[^"]*${f.fileName}"[^>]*></script>`), ''); text = text.replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script>\n</body>`); delete out[f.fileName]; }
      else if (f.fileName.endsWith('.css')) { text = text.replace(new RegExp(`<link rel="stylesheet"[^>]*href="[^"]*${f.fileName}"[^>]*>`), () => `<style>${f.source}</style>`); delete out[f.fileName]; }
    }
    // 함께 묶은 라이브러리(MIT)의 저작권 글을 맨 앞에 남긴다
    const notes = [['three.js', 'node_modules/three/LICENSE'], ['Tweakpane', 'licenses/tweakpane.txt']].map(([name, at]) => `${name}\n${fs.readFileSync(new URL(at, import.meta.url), 'utf8').trim()}`).join('\n\n');
    html.source = text.replace(/^(<!DOCTYPE html>)/i, (d) => `${d}\n<!--\n${notes}\n-->`); html.fileName = 'rain-simulator.html';
  },
};

export default defineConfig({
  plugins: [bundleText, oneFile],
  build: { assetsInlineLimit: 1e9, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 1500, rollupOptions: { output: { inlineDynamicImports: true } } },
});
