import { execFileSync } from 'node:child_process';
import path from 'node:path';

const DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/ecommerce_test?schema=public';

export default function globalSetup(): void {
  process.env.DATABASE_URL = DATABASE_URL;
  execFileSync(
    process.execPath,
    ['--import', 'tsx', 'prisma/seed-smoke-order.ts'],
    {
      cwd: path.join(process.cwd(), 'packages/data'),
      env: { ...process.env, DATABASE_URL },
      stdio: 'inherit',
    },
  );
}
