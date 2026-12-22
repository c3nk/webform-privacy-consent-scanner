/** Merge static and dynamic observations without discarding either source. */
export function mergeDetectionResults(staticResult = {}, dynamicResult = {}) {
  const merged = { ...staticResult };
  merged.detected_types = [...new Set([
    ...(staticResult.detected_types || []),
    ...(dynamicResult.detected_types || [])
  ])];

  for (const key of ['target_website', 'yourcompany', 'example', 'google', 'hubspot', 'microsoft', 'formstack']) {
    merged[key] = Boolean(staticResult[key] || dynamicResult[key]);
  }

  if (dynamicResult.evidence) merged.evidence = dynamicResult.evidence;
  merged.has_cmp = Boolean(staticResult.has_cmp || dynamicResult.has_cmp);
  merged.cmp_vendor = dynamicResult.cmp_vendor || staticResult.cmp_vendor || null;
  merged.cmp_evidence = dynamicResult.cmp_evidence || staticResult.cmp_evidence || null;

  const uniqueByJson = (items = []) => {
    const seen = new Set();
    return items.filter(item => {
      const key = JSON.stringify(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  merged.collectors = uniqueByJson([
    ...(staticResult.collectors || []), ...(dynamicResult.collectors || [])
  ]);
  merged.linked_forms = uniqueByJson([
    ...(staticResult.linked_forms || []), ...(dynamicResult.linked_forms || [])
  ]);
  merged.collectors_detected = merged.collectors.length > 0;
  merged.collector_link_count = merged.collectors.filter(item => item.relation === 'link').length;
  merged.collector_embed_count = merged.collectors.filter(item =>
    ['embed-iframe', 'embed-script'].includes(item.relation)
  ).length;
  return merged;
}
