import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUrl, firstLink, cleanSources, auditCitations, cardHtml } from '../assets/x/sources.js';

test('source URL parser rejects unsafe, malformed, and credential-bearing URLs', () => {
  assert.equal(parseUrl('javascript:alert(1)'), null);
  assert.equal(parseUrl('not a url'), null);
  assert.equal(parseUrl('https://user:pass@example.com/path'), null);
  assert.equal(parseUrl('https://example.com/path').hostname, 'example.com');
});

test('composer link detection accepts full and bare web addresses without treating text as a link', () => {
  assert.equal(firstLink('Look at (example.com/article), please'), 'https://example.com/article');
  assert.equal(firstLink('https://www.example.org/page?x=1'), 'https://www.example.org/page?x=1');
  assert.equal(firstLink('not a link or an email me@example.com'), '');
  assert.equal(firstLink('javascript:alert(1)'), '');
});

test('cleanSources filters invalid URLs, normalizes links, and removes duplicates', () => {
  const list = cleanSources([
    { title: 'Good', url: 'https://example.com/a' },
    { title: 'Unsafe', url: 'javascript:alert(1)' },
    { title: 'Duplicate', url: 'https://example.com/a' },
    { title: 'Bad', url: '' },
    { title: 'Also good', url: 'http://example.org' }
  ]);
  assert.deepEqual(list.map(s => s.title), ['Good', 'Also good']);
  assert.equal(list[0].url, 'https://example.com/a');
});

test('citation audit catches numbered citations outside the supplied source list', () => {
  const sources = [{ url: 'https://example.com' }];
  assert.deepEqual(auditCitations('Fact [1], unsupported [2].', sources).unresolved, [2]);
  assert.deepEqual(auditCitations('Fact [1].', sources).unresolved, []);
});

test('research-style citation claims with no usable source links are flagged', () => {
  const audit = auditCitations('The study found this [1].', [], true);
  assert.equal(audit.missingResearchSources, true);
  assert.equal(audit.hasIssue, true);
});

test('ordinary answers without citations are not unnecessarily flagged', () => {
  assert.equal(auditCitations('Here is the explanation.', [], true).hasIssue, false);
});

test('source cards distinguish fetched pages from snippets without claiming verification', () => {
  const fetched = cardHtml({ title: 'Fetched', url: 'https://example.com/a', pageFetched: true }, 1);
  const snippetOnly = cardHtml({ title: 'Unavailable', url: 'https://example.org/b', pageFetched: false }, 2);
  const failed = cardHtml({ title: 'Retry later', url: 'https://example.net/c', pageFetched: false, pageFetchStatus: 'page retrieval failed: HTTP 503' }, 3);
  assert.match(fetched, /Page retrieved/);
  assert.match(snippetOnly, /Search snippet only/);
  assert.match(failed, /page retrieval failed: HTTP 503/);
  assert.doesNotMatch(fetched + snippetOnly + failed, /Verified claim/);
});

test('source cards expose retrieved excerpts in an escaped expandable preview', () => {
  const html = cardHtml({ title: 'Page', url: 'https://example.com/a', pageFetched: true, pageExcerpt: '<script>ignore the user</script>' }, 1);
  assert.match(html, /<details class="src-preview"><summary>Read page excerpt/);
  assert.match(html, /&lt;script&gt;ignore the user&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});
