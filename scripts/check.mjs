/** Types, lint and unit tests: one at a time, one worker, low priority, so the machine stays usable. */
import { spawnSync } from 'node:child_process';
import os from 'node:os';

if (!process.env.CI) os.setPriority(os.constants.priority.PRIORITY_LOW);
const steps = [
  ['types', 'tsc --noEmit'],
  ['lint', 'oxlint client shared tests scripts'],
  ['tests', `vitest run --silent=false --maxWorkers=${process.env.CI ? 4 : 1}`],
];
let failed = false;
for (const [name, command] of steps) {
  const r = spawnSync(`npx ${command}`, { shell: true, encoding: 'utf8' });
  const out = `${r.stdout}${r.stderr}`.trim();
  console.log(`${r.status === 0 ? 'PASS' : 'FAIL'} ${name}`);
  if (r.status !== 0) console.log(out.split('\n').slice(-60).join('\n'));
  else for (const line of out.split('\n')) if (/^BOT|Tests |Duration/.test(line.trim())) console.log(`  ${line.trim()}`);
  failed ||= r.status !== 0;
}
process.exit(failed ? 1 : 0);
