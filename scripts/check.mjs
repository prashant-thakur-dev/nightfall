/**
 * Types, lint and tests. They do not depend on each other, so they run side by side.
 * Low priority and two test workers keep an 8-thread laptop usable meanwhile.
 */
import { spawn } from 'node:child_process';
import os from 'node:os';

if (!process.env.CI) os.setPriority(os.constants.priority.PRIORITY_LOW);
const steps = [
  ['types', 'tsc --noEmit'],
  ['lint', 'oxlint client shared tests scripts'],
  ['tests', `vitest run --silent=false --maxWorkers=${process.env.CI ? 4 : 2}`],
];
const run = ([name, command]) => new Promise((done) => {
  const child = spawn(`npx ${command}`, { shell: true });
  let text = '';
  child.stdout.on('data', (d) => { text += d; });
  child.stderr.on('data', (d) => { text += d; });
  child.on('close', (code) => {
    const out = text.trim().split('\n');
    console.log(`${code === 0 ? 'PASS' : 'FAIL'} ${name}`);
    if (code !== 0) console.log(out.slice(-60).join('\n'));
    else for (const line of out) if (/^BOT|Tests |Duration/.test(line.trim())) console.log(`  ${line.trim()}`);
    done(code === 0);
  });
});
const ok = await Promise.all(steps.map(run));
process.exit(ok.every(Boolean) ? 0 : 1);
