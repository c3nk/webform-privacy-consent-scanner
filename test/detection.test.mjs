import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDetectionResults } from '../lib/detection.mjs';

test('mergeDetectionResults preserves static findings and adds dynamic findings', () => {
  const result = mergeDetectionResults(
    {
      detected_types: ['google'], google: true, has_cmp: false,
      collectors: [{ matched_url: 'https://a.test', relation: 'link' }],
      linked_forms: [{ url: 'https://a.test/form' }]
    },
    {
      detected_types: ['hubspot'], hubspot: true, has_cmp: true,
      cmp_vendor: 'Cookiebot', cmp_evidence: 'cookiebot',
      collectors: [
        { matched_url: 'https://a.test', relation: 'link' },
        { matched_url: 'https://b.test', relation: 'embed-iframe' }
      ],
      linked_forms: [{ url: 'https://b.test/form' }]
    }
  );

  assert.deepEqual(result.detected_types, ['google', 'hubspot']);
  assert.equal(result.google, true);
  assert.equal(result.hubspot, true);
  assert.equal(result.cmp_vendor, 'Cookiebot');
  assert.equal(result.collectors.length, 2);
  assert.equal(result.collector_link_count, 1);
  assert.equal(result.collector_embed_count, 1);
  assert.equal(result.linked_forms.length, 2);
});
