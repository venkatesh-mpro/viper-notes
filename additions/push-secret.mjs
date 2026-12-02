// Reads ADDITIONS_ADMIN_SECRET from the repo-root `.env` (gitignored) and stores it as the
// Worker's ADMIN_SECRET in Cloudflare's secret store. The value is never printed and never
// reaches the Vercel build or the public site.
//
// Usage (from additions/):  npm run secret
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const envPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
let secret;
try {
  const line = readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('ADDITIONS_ADMIN_SECRET='));
  secret = line?.slice('ADDITIONS_ADMIN_SECRET='.length).trim();
} catch {
  console.error(`Could not read ${envPath}`);
  process.exit(1);
}
if (!secret || secret.length < 32) {
  console.error('ADDITIONS_ADMIN_SECRET in .env is missing or shorter than 32 characters.');
  process.exit(1);
}

const wranglerBin = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'node_modules',
  'wrangler',
  'bin',
  'wrangler.js',
);
const child = spawn(process.execPath, [wranglerBin, 'secret', 'put', 'ADMIN_SECRET'], {
  stdio: ['pipe', 'inherit', 'inherit'],
});
child.stdin.end(secret);
child.on('exit', (code) => process.exit(code ?? 1));
