/** Inline the production build into one HTML file that runs by double-clicking it. */
import { readFileSync, writeFileSync } from 'node:fs';

let html = readFileSync('dist/index.html', 'utf8');
const asset = (path) => readFileSync(`dist/${path.replace(/^\//, '')}`, 'utf8');
let script = '';
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, src) => {
  script = asset(src).replaceAll('</script', '<\\/script');
  return '';
});
// Recordings and pictures become data URLs, so the one file still works offline.
script = script.replace(/new URL\((['"`])([^'"`]+\.(?:mp3|webp))\1,\s*import\.meta\.url\)/g, (_, _q, file) =>
  `new URL("data:${file.endsWith('mp3') ? 'audio/mpeg' : 'image/webp'};base64,${readFileSync(`dist/assets/${file.split('/').pop()}`).toString('base64')}")`);
if (/new URL\(["'`][^"'`]+\.(mp3|webp)/.test(script)) throw new Error('Some files were not inlined');
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, href) => `<style>${asset(href)}</style>`);
html = html.replace('</body>', () => `<script type="module">${script}</script></body>`);
if (!script || /(src|href)="[./]*assets/.test(html)) throw new Error('Some build assets were not inlined');
writeFileSync('NIGHTFALL-demo.html', html);
console.log(`NIGHTFALL-demo.html ${(html.length / 1024).toFixed(0)} KB`);
