#!/usr/bin/env node
/* Validate the JSON data files that drive the site. Exit 1 on structural errors. */

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const errors = [];
const warnings = [];

const fail = (message) => errors.push(message);
const warn = (message) => warnings.push(message);

async function readJSON(rel) {
  const file = path.join(ROOT, rel);
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    fail(`${rel}: cannot read/parse — ${error.message}`);
    return null;
  }
}

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
const isHttp = (value) => /^https?:\/\//i.test(String(value || ''));

function walkStrings(value, visit) {
  if (typeof value === 'string') visit(value);
  else if (Array.isArray(value)) value.forEach((item) => walkStrings(item, visit));
  else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => walkStrings(item, visit));
  }
}

const site = await readJSON('data/site.json');
if (site) {
  if (!site.name || !site.domain) fail('site.json: name/domain required');
  if (!Array.isArray(site.sections) || site.sections.length < 3) {
    fail('site.json: sections[] should describe the three boards');
  }
}

const feeds = await readJSON('data/feeds.json');
const feedIds = new Set();
if (feeds) {
  if (!Array.isArray(feeds.feeds) || !feeds.feeds.length) {
    fail('feeds.json: feeds[] is empty');
  }
  for (const feed of feeds.feeds || []) {
    if (!feed.id || !feed.name || !feed.url) {
      fail(`feeds.json: feed missing id/name/url (${JSON.stringify(feed.id || feed.name)})`);
      continue;
    }
    if (feedIds.has(feed.id)) fail(`feeds.json: duplicate feed id "${feed.id}"`);
    feedIds.add(feed.id);
    if (!['news', 'academic'].includes(feed.section)) {
      fail(`feeds.json: "${feed.id}" section must be news|academic`);
    }
    if (!isHttp(feed.url)) fail(`feeds.json: "${feed.id}" url must be http(s)`);
  }
}

for (const [file, section] of [
  ['data/news.json', 'news'],
  ['data/academic.json', 'academic'],
]) {
  const doc = await readJSON(file);
  if (!doc) continue;
  if (!Array.isArray(doc.items)) {
    fail(`${file}: items[] required`);
    continue;
  }
  for (const item of doc.items) {
    if (!item.id || !item.title || !item.url) {
      fail(`${file}: item missing id/title/url (${item.id || item.title || '?'})`);
    }
    if (item.date && !isDate(item.date)) {
      fail(`${file}: item "${item.id}" date should be YYYY-MM-DD`);
    }
    if (!isHttp(item.url)) fail(`${file}: item "${item.id}" url must be http(s)`);
  }
  if (!isDate(doc.updated)) warn(`${file}: updated should be YYYY-MM-DD`);
  console.log(`${file}: ${doc.items.length} item(s) · ${section}`);
}

const index = await readJSON('data/special/index.json');
const columnIds = new Set();
if (index) {
  if (!Array.isArray(index.columns)) fail('special/index.json: columns[] required');
  for (const column of index.columns || []) {
    if (!column.id || !column.title || !column.page) {
      fail(`special/index.json: column missing id/title/page (${column.id || '?'})`);
      continue;
    }
    if (columnIds.has(column.id)) fail(`special/index.json: duplicate id "${column.id}"`);
    columnIds.add(column.id);
    if (!isDate(column.updated)) warn(`special/${column.id}: updated should be YYYY-MM-DD`);
    if (!isHttp(column.page)) {
      // page is a local file; existence is checked below
      try {
        await stat(path.join(ROOT, 'special', column.page));
      } catch (error) {
        fail(`special/index.json: page not found — special/${column.page}`);
      }
    }
    console.log(`special/index.json: ${column.id} → special/${column.page}`);
  }
}

const BLOCK_TYPES = new Set([
  'h2',
  'h3',
  'p',
  'small',
  'ul',
  'ol',
  'table',
  'facts',
  'quote',
  'callout',
  'timeline',
  'divider',
]);

for (const id of columnIds) {
  const article = await readJSON(`data/special/${id}.json`);
  if (!article) continue;
  if (!article.title) fail(`special/${id}.json: title required`);
  if (!Array.isArray(article.blocks) || !article.blocks.length) {
    fail(`special/${id}.json: blocks[] is empty`);
  }
  const sourceIds = new Set();
  if (!Array.isArray(article.sources) || !article.sources.length) {
    fail(`special/${id}.json: sources[] is empty`);
  }
  for (const source of article.sources || []) {
    if (!source.id || !source.title || !source.url) {
      fail(`special/${id}.json: source missing id/title/url (${source.id || '?'})`);
      continue;
    }
    if (sourceIds.has(source.id)) {
      fail(`special/${id}.json: duplicate source id "${source.id}"`);
    }
    sourceIds.add(source.id);
    if (!isHttp(source.url)) fail(`special/${id}.json: source "${source.id}" url must be http(s)`);
    if (!source.accessed) warn(`special/${id}.json: source "${source.id}" missing accessed date`);
  }

  for (const block of article.blocks || []) {
    if (!BLOCK_TYPES.has(block.type)) {
      fail(`special/${id}.json: unknown block type "${block.type}"`);
      continue;
    }
    if (block.type === 'table') {
      const width = (block.head || []).length;
      for (const row of block.rows || []) {
        if (width && row.length !== width) {
          fail(`special/${id}.json: table row has ${row.length} cells, head has ${width}`);
        }
      }
    }
    walkStrings(block, (text) => {
      for (const match of text.matchAll(/\[\[s:([\w-]+)\]\]/g)) {
        if (!sourceIds.has(match[1])) {
          fail(`special/${id}.json: citation [[s:${match[1]}]] has no matching source`);
        }
      }
    });
  }
  console.log(
    `special/${id}.json: ${(article.blocks || []).length} block(s) · ${(article.sources || []).length} source(s)`
  );
}

if (warnings.length) {
  console.warn('\nWarnings:');
  warnings.forEach((message) => console.warn(`  - ${message}`));
}

if (errors.length) {
  console.error('\nErrors:');
  errors.forEach((message) => console.error(`  - ${message}`));
  process.exitCode = 1;
} else {
  console.log('\nData OK.');
}
