/** Inline the production build into one HTML file that runs by double-clicking it. */
import { readFileSync, writeFileSync } from 'node:fs';

let html = readFileSync('dist/index.html', 'utf8');
const asset = (path) => readFileSync(`dist/${path.replace(/^\//, '')}`, 'utf8');
let script = '';
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, src) => {
  script = asset(src).replaceAll('</script', '<\\/script');
  return '';
});
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_, href) => `<style>${asset(href)}</style>`);
html = html.replace('</body>', () => `<script type="module">${script}</script></body>`);
if (!script || /(src|href)="[./]*assets/.test(html)) throw new Error('Some build assets were not inlined');
writeFileSync('NIGHTFALL-demo.html', html);
console.log(`NIGHTFALL-demo.html ${(html.length / 1024).toFixed(0)} KB`);
