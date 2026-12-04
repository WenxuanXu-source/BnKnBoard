#!/usr/bin/env node
/* Fetch every RSS/Atom feed listed in data/feeds.json.
   Writes data/feed-cache.json and data/feeds.opml; only rewrites when content changes. */

import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(__dirname, '..', 'data');
const CACHE_FILE = path.join(DATA, 'feed-cache.json');
const OPML_FILE = path.join(DATA, 'feeds.opml');
const MAX_ITEMS = 30;
const SUMMARY_CHARS = 280;
const UA = 'WenxuanXuBoard/1.0 (+https://board.wenxuanxu.uk; RSS reader)';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function safeChar(code) {
  try {
    return String.fromCodePoint(code);
  } catch (error) {
    return '';
  }
}

function decodeEntities(input) {
  return String(input ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (m, hex) => safeChar(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (m, dec) => safeChar(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function cleanValue(raw) {
  if (!raw) return '';
  let value = String(raw).trim();
  value = value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  /* Decode first: many feeds double-escape their HTML (&lt;p&gt;), so tags
     only appear after entity decoding; decode twice for &amp;lt; too. */
  value = decodeEntities(decodeEntities(value));
  value = value.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  value = value.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  value = value.replace(/<[^>]+>/g, ' ');
  value = value.replace(/\s+/g, ' ').trim();
  return value.replace(/\s+([,.;:!?%，。；：！？、）】」』])/g, '$1');
}

function getTag(block, names) {
  for (const name of names) {
    const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i');
    const match = block.match(re);
    if (match) {
      const value = cleanValue(match[1]);
      if (value) return value;
    }
  }
  return '';
}

function atomLink(block) {
  const links = Array.from(block.matchAll(/<link\b([^>]*?)\/?>/gi)).map((m) => m[1]);
  const pick =
    links.find((attrs) => /rel=["']alternate["']/i.test(attrs)) ||
    links.find((attrs) => !/rel=/i.test(attrs)) ||
    links[0];
  if (!pick) return '';
  const href = pick.match(/href=["']([^"']+)["']/i);
  return href ? decodeEntities(href[1]).trim() : '';
}

function isoDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

/* Some CMS feeds prepend the title, byline and timestamp to the summary;
   drop that boilerplate when it merely repeats what the card already shows. */
function tidySummary(title, summary) {
  if (!summary) return '';
  let text = summary;
  if (title && text.startsWith(title)) {
    text = text.slice(title.length).trimStart();
    text = text.replace(
      /^[^]{0,80}?\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s*\d{2}\/\d{2}\/\d{4}\s*-\s*\d{1,2}:\d{2}(?:\s*[AP]M)?\s*/i,
      ''
    );
  }
  text = text.replace(/\s+Byline\(s\)[\s\S]*$/i, '');
  return text.trim();
}

function hashId(feedId, key) {
  return createHash('sha1').update(`${feedId}|${key}`).digest('hex').slice(0, 16);
}

function truncate(text) {
  if (!text) return '';
  const chars = Array.from(text);
  return chars.length > SUMMARY_CHARS ? chars.slice(0, SUMMARY_CHARS).join('') + '…' : text;
}

function parseFeed(xml, feedId) {
  const isAtom = /<feed[\s>]/i.test(xml);
  const pattern = isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi;
  const blocks = Array.from(xml.matchAll(pattern), (m) => m[0]);
  const items = [];

  for (const block of blocks) {
    const title = getTag(block, ['title']);
    const url = isAtom
      ? atomLink(block)
      : getTag(block, ['link']) || atomLink(block);
    if (!title || !url || !/^https?:\/\//i.test(url)) continue;
    const guid = getTag(block, ['guid', 'id']) || url;
    const published = isoDate(
      getTag(block, ['pubDate', 'published', 'updated', 'dc:date'])
    );
    const summary = truncate(
      tidySummary(
        title,
        getTag(block, ['description', 'summary', 'content:encoded', 'content'])
      )
    );
    const author = getTag(block, ['dc:creator', 'author', 'name']);
    items.push({
      id: hashId(feedId, `${guid}|${url}`),
      title,
      url,
      published,
      summary,
      author,
    });
  }

  const seen = new Set();
  return items.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

async function fetchFeed(feed) {
  const res = await fetch(feed.url, {
    headers: {
      'user-agent': UA,
      accept:
        'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) {
    throw new Error('not an RSS/Atom document');
  }
  return parseFeed(xml, feed.id).slice(0, MAX_ITEMS);
}

async function readJSON(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

function stableString(cache) {
  return JSON.stringify(
    (cache.feeds || []).map((feed) => ({
      id: feed.id,
      status: feed.status,
      error: feed.error || '',
      items: feed.items || [],
    }))
  );
}

function buildOPML(feeds) {
  const groups = new Map();
  for (const feed of feeds) {
    const key = feed.section === 'news' ? 'News' : 'Academic News';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(feed);
  }
  const escape = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const body = Array.from(groups.entries())
    .map(([name, list]) => {
      const outlines = list
        .map(
          (feed) =>
            `      <outline text="${escape(feed.name)}" title="${escape(feed.name)}" type="rss" xmlUrl="${escape(feed.url)}" htmlUrl="${escape(feed.site || feed.url)}"/>`
        )
        .join('\n');
      return `    <outline text="${escape(name)}" title="${escape(name)}">\n${outlines}\n    </outline>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>Wenxuan Xu's Board — Feeds</title>\n  </head>\n  <body>\n${body}\n  </body>\n</opml>\n`;
}

async function main() {
  const feedsDoc = await readJSON(path.join(DATA, 'feeds.json'));
  if (!feedsDoc || !Array.isArray(feedsDoc.feeds)) {
    throw new Error('data/feeds.json is missing or invalid');
  }
  const previous = await readJSON(CACHE_FILE);
  const previousById = new Map(
    (previous?.feeds || []).map((feed) => [feed.id, feed])
  );

  const results = [];
  for (const feed of feedsDoc.feeds) {
    const prev = previousById.get(feed.id);
    const base = {
      id: feed.id,
      name: feed.name,
      section: feed.section,
      url: feed.url,
      site: feed.site || feed.url,
    };

    if (feed.enabled === false) {
      results.push({
        ...base,
        status: 'disabled',
        error: '',
        fetched: prev?.fetched || '',
        count: (prev?.items || []).length,
        items: prev?.items || [],
      });
      console.log(`[skip] ${feed.id} (disabled)`);
      continue;
    }

    try {
      const items = await fetchFeed(feed);
      results.push({
        ...base,
        status: 'ok',
        error: '',
        fetched: new Date().toISOString(),
        count: items.length,
        items,
      });
      console.log(`[ok]   ${feed.id}: ${items.length} items`);
    } catch (error) {
      const message = String(error?.message || error).slice(0, 200);
      const items = prev?.items || [];
      results.push({
        ...base,
        status: 'error',
        error: message,
        fetched: prev?.fetched || '',
        count: items.length,
        items,
      });
      console.warn(`[fail] ${feed.id}: ${message}`);
    }
    await sleep(250);
  }

  const cache = {
    generated: new Date().toISOString(),
    generator: 'scripts/fetch-feeds.mjs',
    feeds: results,
  };

  const previousStable = previous ? stableString(previous) : '';
  const nextStable = stableString(cache);
  if (previous && previousStable === nextStable) {
    console.log('No feed changes; cache left untouched.');
  } else {
    await writeFile(CACHE_FILE, JSON.stringify(cache, null, 2) + '\n', 'utf8');
    console.log(`Wrote ${path.relative(process.cwd(), CACHE_FILE)}.`);
  }

  const opml = buildOPML(feedsDoc.feeds);
  let oldOPML = '';
  try {
    oldOPML = await readFile(OPML_FILE, 'utf8');
  } catch (error) {}
  if (opml !== oldOPML) {
    await writeFile(OPML_FILE, opml, 'utf8');
    console.log(`Wrote ${path.relative(process.cwd(), OPML_FILE)}.`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
