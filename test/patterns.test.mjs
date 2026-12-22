import test from 'node:test';
import assert from 'node:assert/strict';
import { globMatch, normalizeUrl, parseCollectorPatterns } from '../lib/patterns.mjs';

test('normalizeUrl resolves relative and protocol-relative URLs', () => {
  assert.equal(normalizeUrl('/forms/contact', 'https://example.test/a/page').href, 'https://example.test/forms/contact');
  assert.equal(normalizeUrl('forms/contact', 'https://example.test/a/page').href, 'https://example.test/a/forms/contact');
  assert.equal(normalizeUrl('//cdn.example.test/form', 'https://example.test').href, 'https://cdn.example.test/form');
  assert.equal(normalizeUrl('javascript:alert(1)', 'https://example.test'), null);
});

test('globMatch supports exact and wildcard hosts', () => {
  assert.equal(globMatch(new URL('https://forms.example.test/contact/1'), 'forms.example.test/contact/*'), true);
  assert.equal(globMatch(new URL('https://sub.example.test/contact/1'), '*.example.test/contact/*'), true);
  assert.equal(globMatch(new URL('https://other.test/contact/1'), '*.example.test/contact/*'), false);
});

test('parseCollectorPatterns trims and ignores empty patterns', () => {
  assert.deepEqual(parseCollectorPatterns(' a/*, ,b/* '), ['a/*', 'b/*']);
});
