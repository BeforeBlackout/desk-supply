import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const envPath = resolve(root, '.env.test');

for (const line of readFileSync(envPath, 'utf8').split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eq = trimmed.indexOf('=');
  if (eq === -1) continue;
  process.env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
}

const env = { ...process.env };

function run(command, options = {}) {
  execSync(command, { cwd: root, stdio: 'inherit', env, ...options });
}

run('docker compose up -d --wait');

try {
  execSync('docker compose exec -T postgres psql -U postgres -c "CREATE DATABASE ecommerce_test;"', {
    cwd: root,
    env,
    stdio: 'pipe',
  });
} catch (error) {
  const message = `${error.stderr ?? ''}${error.stdout ?? ''}${error.message ?? ''}`;
  if (!message.includes('already exists')) {
    throw error;
  }
}

run('pnpm --filter @e-commerce/data exec prisma migrate deploy');
run('pnpm --filter @e-commerce/data exec prisma db seed');
