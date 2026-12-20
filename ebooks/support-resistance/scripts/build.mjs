/** Satu perintah untuk membangun ulang PDF, chart, dan integrasi web. */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const steps = [
  ['chart', 'render-charts.mjs'],
  ['ebook', 'render-ebook.mjs'],
  ['web', 'sync-app.mjs'],
];

for (const [label, script] of steps) {
  process.stdout.write(`\n== ${label} ==\n`);
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', script)], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}
process.stdout.write('\nBuild selesai.\n');
