import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runFilter(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'filter.mjs'), ...args], {
      cwd, stdio: ['ignore', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr }));
  });
}

test('filter supports nested attributes, case-insensitive contains, and explicit output', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'webform-filter-'));
  try {
    const input = path.join(dir, 'results.json');
    const output = path.join(dir, 'report.txt');
    await writeFile(input, JSON.stringify([
      { url: 'https://EXAMPLE.test/a', metadata: { vendor: 'CookieBot' }, detected_types: ['google'] },
      { url: 'https://other.test/b', metadata: { vendor: 'OneTrust' }, detected_types: ['hubspot'] }
    ]));

    const result = await runFilter([
      '--input', input,
      '--attr', 'metadata.vendor',
      '--value', 'cookie',
      '--contains', '--ci', '--out', output
    ], '/tmp');

    assert.equal(result.code, 0, result.stderr);
    const report = await readFile(output, 'utf8');
    assert.match(report, /Filtered results: 1/);
    assert.match(report, /https:\/\/EXAMPLE\.test\/a/);
    assert.doesNotMatch(report, /other\.test/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
