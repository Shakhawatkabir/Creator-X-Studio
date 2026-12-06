import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, '.tmp-test-build');
await fs.mkdir(outDir, { recursive: true });

try {
  const testEntry = path.join(root, 'tests', 'workflowAndSecurity.test.ts');
  const bundledFile = path.join(outDir, 'workflowAndSecurity.test.mjs');

  await build({
    entryPoints: [testEntry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outfile: bundledFile,
    external: ['node:*'],
    logLevel: 'silent',
  });

  execFileSync(process.execPath, ['--test', bundledFile], { stdio: 'inherit' });
} finally {
  await fs.rm(outDir, { recursive: true, force: true }).catch(() => {});
}
