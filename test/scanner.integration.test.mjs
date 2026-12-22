import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let server;
let baseUrl;

before(async () => {
  server = createServer(async (req, res) => {
    if (req.url === '/slow') await new Promise(resolve => setTimeout(resolve, 80));
    const body = req.url === '/dynamic'
      ? `<!doctype html><button data-testid="cookie-consent">Accept</button><script>
          const formMarker = ['hbspt', 'forms', 'create'].join('.');
          const collectorHost = ['forms', 'example.com'].join('.');
          document.querySelector('[data-testid="cookie-consent"]').addEventListener('click', () => {
            document.body.insertAdjacentHTML('beforeend', '<div>' + formMarker + '({portalId: 42})</div><iframe src="https://' + collectorHost + '/dynamic"></iframe><span>Cookiebot</span>');
          });
        </script>`
      : '<!doctype html><a href="/slow">Slow</a><a href="https://forms.example.com/contact">External form</a><iframe src="https://forms.example.com/embed"></iframe><script>hbspt.forms.create({portalId: 123})</script>';
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(body);
  }).listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

function runScanner(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'scanner.mjs'), ...args], { cwd: '/tmp', stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, stdout, stderr }));
  });
}

test('scanner keeps input order, finds collectors, and emits both formats', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'webform-scanner-'));
  try {
    const input = path.join(dir, 'urls.txt');
    await writeFile(input, `${baseUrl}/slow\n${baseUrl}/fast\n`);
    const result = await runScanner([
      '--input', input, '--out', path.join(dir, 'results'),
      '--collectors', '*.example.com/*', '--concurrency', '2', '--cmp'
    ]);

    assert.equal(result.code, 0, result.stderr);
    const csv = await readFile(path.join(dir, 'results.csv'), 'utf8');
    const json = JSON.parse(await readFile(path.join(dir, 'results.json'), 'utf8'));
    assert.deepEqual(json.map(item => item.url), [`${baseUrl}/slow`, `${baseUrl}/fast`]);
    assert.equal(json[0].method, 'static');
    assert.equal(json[0].is_hubspot_form, true);
    assert.equal(json[0].collector_link_count, 1);
    assert.equal(json[0].collector_embed_count, 1);
    assert.match(csv.split('\n')[0], /^url,method,status,/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('scanner rejects invalid concurrency without starting a scan', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'webform-scanner-'));
  try {
    const input = path.join(dir, 'urls.txt');
    await writeFile(input, `${baseUrl}/fast\n`);
    const result = await runScanner(['--input', input, '--concurrency', '0']);
    assert.notEqual(result.code, 0);
    assert.match(`${result.stdout}${result.stderr}`, /concurrency.*positive integer/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('scanner reports invalid URL rows instead of aborting the batch', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'webform-scanner-'));
  try {
    const input = path.join(dir, 'urls.txt');
    await writeFile(input, 'not-a-url\n');
    const result = await runScanner(['--input', input, '--out', path.join(dir, 'invalid.csv')]);
    assert.equal(result.code, 0, result.stderr);
    const [item] = JSON.parse(await readFile(path.join(dir, 'invalid.json'), 'utf8'));
    assert.equal(item.status, 0);
    assert.match(item.note, /invalid_url/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('dynamic scan captures JavaScript-injected form, collector, and CMP after consent', async t => {
  if (!existsSync(chromium.executablePath())) {
    t.skip('Playwright Chromium is not installed; CI installs it before running tests');
    return;
  }

  const dir = await mkdtemp(path.join(tmpdir(), 'webform-scanner-'));
  try {
    const input = path.join(dir, 'urls.txt');
    await writeFile(input, `${baseUrl}/dynamic\n`);
    const result = await runScanner([
      '--input', input,
      '--out', path.join(dir, 'dynamic.csv'),
      '--dynamic',
      '--cmp',
      '--wait', '0',
      '--collectors', '*.example.com/*'
    ]);

    assert.equal(result.code, 0, result.stderr);
    const [item] = JSON.parse(await readFile(path.join(dir, 'dynamic.json'), 'utf8'));
    assert.equal(item.method, 'dynamic');
    assert.equal(item.is_hubspot_form, true);
    assert.equal(item.collector_embed_count, 1);
    assert.equal(item.has_cmp, true);
    assert.equal(item.cmp_vendor, 'Cookiebot');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
