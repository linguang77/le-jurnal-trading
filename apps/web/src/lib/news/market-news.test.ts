import { describe, expect, it } from 'vitest';
import { parseRssItems } from './market-news';

const rss = `<?xml version="1.0"?><rss><channel>
  <item>
    <title><![CDATA[Gold holds near record as Fed cuts loom]]></title>
    <link>https://news.google.com/rss/articles/abc123?oc=5</link>
    <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
    <source>Example Market Wire</source>
  </item>
  <item>
    <title>Oil prices slip on demand worries &amp; supply</title>
    <link>javascript:alert(1)</link>
    <pubDate>Tue, 01 Dec 2026 09:00:00 GMT</pubDate>
    <source>Bad Source</source>
  </item>
  <item>
    <title>Missing link</title>
    <pubDate>Tue, 01 Dec 2026 08:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

describe('parseRssItems', () => {
  it('parses real RSS items and rejects unsafe or incomplete ones', () => {
    const items = parseRssItems(rss, 'commodity');
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('Gold holds near record as Fed cuts loom');
    expect(items[0]?.source).toBe('Example Market Wire');
    expect(items[0]?.category).toBe('commodity');
    expect(items[0]?.publishedAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('decodes HTML entities in titles', () => {
    const encoded = rss.replace('Gold holds near record as Fed cuts loom', 'Oil &amp; gas rise');
    const items = parseRssItems(encoded, 'commodity');
    // The javascript: item is still rejected; the modified valid item is kept.
    expect(items[0]?.title).toBe('Oil & gas rise');
  });
});
