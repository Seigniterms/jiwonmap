import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const projectRoot = path.resolve(__dirname, '..');

export function moduleUrl(relativePath) {
  return pathToFileURL(path.join(projectRoot, relativePath)).href;
}

export function runTsScript(source, env = process.env) {
  const tempRoot = path.join(projectRoot, '.sisyphus', 'tmp-tests');
  fs.mkdirSync(tempRoot, { recursive: true });

  const tempDir = fs.mkdtempSync(path.join(tempRoot, 'jiwonmap-test-'));
  const scriptPath = path.join(tempDir, 'script.ts');
  fs.writeFileSync(scriptPath, source, 'utf8');

  const result = spawnSync('pnpm', ['exec', 'ts-node-esm', scriptPath], {
    cwd: projectRoot,
    env,
    encoding: 'utf8',
  });

  fs.rmSync(tempDir, { recursive: true, force: true });
  return result;
}
