import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('build', () => {
  it('produces dist/tracker.js within 3 KB gzip', () => {
    const root = resolve(__dirname, '..');
    execFileSync(process.execPath, ['build.mjs'], { cwd: root });
    const code = readFileSync(resolve(root, 'dist/tracker.js'));
    const gz = gzipSync(code).length;
    console.log(`tracker.js: ${code.length} bytes, ${gz} bytes gzip`);
    expect(gz).toBeLessThanOrEqual(3072);
    expect(code.toString()).not.toMatch(/\bimport\s*\(|\brequire\(/);
  });
});
