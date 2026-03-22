import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');

for (const envFile of ['.env', '.env.local']) {
  const envPath = resolve(projectRoot, envFile);
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}
