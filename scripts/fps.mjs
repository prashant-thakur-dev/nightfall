/** Frame rate of the dev build, alone on the machine, for normal and performance mode. */
import os from 'node:os';
import { chromium } from 'playwright-core';
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', ...(process.env.GPU === 'intel' ? [] : ['--force_high_performance_gpu']), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const lowQuality of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript((q) => localStorage.setItem('nightfall.settings', JSON.stringify({ lowQuality: q })), lowQuality);
  await page.goto(process.env.DEV_URL ?? 'http://localhost:5173');
  await page.waitForFunction(() => window.__nightfall);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.getByRole('button', { name: 'Enter the facility' }).click();
  await page.evaluate(() => window.__nightfall.autopilot(true));
  await page.waitForTimeout(2000);
  const ms = await page.evaluate(() => new Promise((done) => {
    const out = [];
    let last = performance.now();
    const tick = (t) => (out.push(t - last), last = t, out.length > 480 ? done(out.slice(5)) : requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  }));
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  if (!lowQuality) console.log(gpu);
  ms.sort((a, b) => a - b);
  const mean = ms.reduce((a, b) => a + b) / ms.length;
  console.log(`1080p ${lowQuality ? 'performance mode' : 'normal'}: ${(1000 / mean).toFixed(0)} fps, p95 frame ${ms[Math.floor(ms.length * 0.95)].toFixed(1)} ms`);
  await page.close();
}
await browser.close();
