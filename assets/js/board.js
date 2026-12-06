/* Wenxuan Xu's Board — data-driven renderer (no dependencies) */

const body = document.body;
const ROOT = body.dataset.root || './';
const PAGE = body.dataset.page || 'home';
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

const EPOCH = Date.UTC(2026, 11, 4); // first edition
const ZH = '〇一二三四五六七八九';
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const pad = (n) => String(n).padStart(2, '0');

/* ---------------------------------------------------------------- utils */

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const zhYear = (year) => Array.from(String(year), (d) => ZH[+d]).join('');

function zhNumber(n) {
  if (n <= 0) return '〇';
  if (n < 10) return ZH[n];
  if (n === 10) return '十';
  if (n < 20) return '十' + ZH[n - 10];
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return ZH[tens] + '十' + (ones ? ZH[ones] : '');
  }
  return String(n);
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isoDay(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fullDate(value) {
  const d = parseDate(value);
  if (!d) return '—';
  return `${zhYear(d.getFullYear())}年${zhNumber(d.getMonth() + 1)}月${zhNumber(d.getDate())}日`;
}

function shortDate(value) {
  const d = parseDate(value);
  if (!d) return { d: '—', m: '' };
  return {
    d: pad(d.getDate()),
    m: `${d.getMonth() + 1}月`,
    dot: `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`,
    iso: isoDay(d),
  };
}

function relTime(value) {
  const d = parseDate(value);
  if (!d) return '';
  const diff = Date.now() - d.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return '剛才';
  if (minutes < 60) return `${minutes} 分鐘前`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} 小時前`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} 天前`;
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

function stamp(value) {
  const d = parseDate(value);
  if (!d) return '';
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dateline() {
  const now = new Date();
  return `${zhYear(now.getFullYear())}年${zhNumber(now.getMonth() + 1)}月${zhNumber(now.getDate())}日 · 星期${WEEK[now.getDay()]}`;
}

function edition() {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.floor((today - EPOCH) / 86400000);
  return `No. ${String(Math.max(1, days + 1)).padStart(3, '0')}`;
}

function inline(text, ctx = {}) {
  let html = esc(text ?? '');
  html = html.replace(/\[\[s:([\w-]+)\]\]/g, (match, id) => {
    const n = ctx.srcNos ? ctx.srcNos.get(id) : null;
    if (!n) return `<span class="cite-missing" title="來源缺失：${esc(id)}">[?]</span>`;
    return `<sup class="cite"><a href="#src-${n}" title="見來源 ${n}">${n}</a></sup>`;
  });
  html = html.replace(
    /\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  return html;
}

function plain(text) {
  return String(text ?? '')
    .replace(/\[\[s:[\w-]+\]\]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*?/g, '')
    .replace(/`/g, '');
}

async function fetchJSON(path, fallback = null) {
  try {
    const url = `${ROOT}data/${path}?v=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (error) {
    console.warn('[board] cannot load', path, error);
    return fallback;
  }
}

/* ---------------------------------------------------------------- chrome */

function setChrome() {
  const now = new Date();
  $$('[data-mastline]').forEach((el) => {
    el.innerHTML = `<span>${dateline()}</span><span class="sep"></span><span>${edition()}</span>`;
  });
  $$('[data-dateline]').forEach((el) => {
    el.textContent = `${dateline()} · ${edition()}`;
  });
  $$('[data-year]').forEach((el) => {
    el.textContent = now.getFullYear();
  });

  const navMap = {
    news: 'news',
    academic: 'academic',
    special: 'special',
    article: 'special',
    feeds: 'feeds',
    about: 'about',
  };
  const active = navMap[PAGE];
  if (active) {
    const link = $(`.nav a[data-nav="${active}"]`);
    if (link) link.setAttribute('aria-current', 'page');
  }

  const toggle = $('[data-theme-toggle]');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const html = document.documentElement;
      const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
      html.dataset.theme = next;
      try {
        localStorage.setItem('wxboard-theme', next);
      } catch (error) {}
    });
  }
}

/* ---------------------------------------------------------------- data */

function feedItems(cache, section) {
  const out = [];
  for (const feed of cache?.feeds || []) {
    if (section && feed.section !== section) continue;
    for (const item of feed.items || []) {
      out.push({
        ...item,
        kind: 'feed',
        feedId: feed.id,
        source: feed.name,
        section: feed.section,
      });
    }
  }
  return out;
}

function mergeItems(curated, cache, section) {
  const items = [];
  for (const item of curated?.items || []) {
    items.push({ ...item, kind: 'edit', source: item.source || '編選' });
  }
  items.push(...feedItems(cache, section));
  items.sort((a, b) => {
    const da = parseDate(a.date || a.published)?.getTime() || 0;
    const db = parseDate(b.date || b.published)?.getTime() || 0;
    if (db !== da) return db - da;
    return (a.kind === 'edit' ? 0 : 1) - (b.kind === 'edit' ? 0 : 1);
  });
  return items;
}

/* ---------------------------------------------------------------- home */

async function renderHome() {
  const [site, index, feedsData, cache, news, academic] = await Promise.all([
    fetchJSON('site.json', {}),
    fetchJSON('special/index.json', { columns: [] }),
    fetchJSON('feeds.json', { feeds: [] }),
    fetchJSON('feed-cache.json', { feeds: [] }),
    fetchJSON('news.json', { items: [] }),
    fetchJSON('academic.json', { items: [] }),
  ]);

  if (site.name) {
    const title = $('[data-site-name]');
    if (title) title.textContent = site.name;
    const domain = $('[data-site-domain]');
    if (domain) domain.textContent = site.domain;
    const motto = $('[data-site-motto]');
    if (motto && site.motto) motto.textContent = site.motto;
  }

  const columns = index?.columns || [];
  const featured = columns.find((c) => c.featured) || columns[0];
  const leadEl = $('[data-front-lead]');
  if (leadEl) {
    if (featured) {
      const no = columns.indexOf(featured) + 1;
      const highlights = (featured.highlights || [])
        .slice(0, 4)
        .map(
          (h, i) =>
            `<li><span class="n">${pad(i + 1)}</span><span>${inline(h)}</span></li>`
        )
        .join('');
      leadEl.innerHTML = `
        <div class="lead-main">
          <p class="kicker">Special News · 子欄目 ${pad(no)}</p>
          <h2><a href="special/${esc(featured.page)}">${esc(featured.title)}</a></h2>
          <p class="lead-sum">${inline(featured.summary || '')}</p>
          <p class="lead-meta">
            <span>${esc(featured.subtitle || '')}</span>
            <span>更新 ${esc(featured.updated || '')}</span>
            <span>${esc(featured.status || '')}</span>
          </p>
        </div>
        <aside class="lead-side">
          <h3>本期看點</h3>
          <ul class="highlights">${highlights || '<li><span class="n">—</span><span>待編</span></li>'}</ul>
          <p class="asof">資料截至 ${esc(featured.asOf || featured.updated || '—')}</p>
        </aside>`;
    } else {
      leadEl.innerHTML = '<p class="empty-note">第一期正在編排。</p>';
    }
  }

  renderMini('news', mergeItems(news, cache, 'news'));
  renderMini('academic', mergeItems(academic, cache, 'academic'));

  const subs = $('[data-subs]');
  if (subs) {
    const list = (feedsData?.feeds || [])
      .slice(0, 9)
      .map(
        (f) =>
          `<a class="sub-chip" href="feeds.html" title="${esc(f.name)}">${esc(f.name)}</a>`
      )
      .join('');
    subs.innerHTML = list || '<span class="empty-note">尚無訂閱。</span>';
  }
}

function renderMini(section, items) {
  const list = $(`[data-mini="${section}"]`);
  if (!list) return;
  if (!items.length) {
    list.innerHTML =
      '<li class="empty-note">此版暫無稿件。訂閱來源更新後會自動排入。</li>';
    return;
  }
  list.innerHTML = items
    .slice(0, 5)
    .map((item) => {
      const d = shortDate(item.date || item.published);
      const title = item.url
        ? `<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a>`
        : esc(item.title);
      return `<li class="mini-item">
        <span class="mini-date">${d.dot || '—'}</span>
        <div>
          <div class="mini-title">${title}</div>
          <div class="mini-src">${esc(item.source || '')}</div>
        </div>
      </li>`;
    })
    .join('');
}

/* ---------------------------------------------------------------- stream */

async function renderBoard(section) {
  const [curated, feedsData, cache] = await Promise.all([
    fetchJSON(section === 'news' ? 'news.json' : 'academic.json', { items: [] }),
    fetchJSON('feeds.json', { feeds: [] }),
    fetchJSON('feed-cache.json', { feeds: [] }),
  ]);

  const items = mergeItems(curated, cache, section);
  const tools = $('[data-tools]');
  const stream = $('[data-stream]');
  const moreBtn = $('[data-more]');
  if (!stream) return;

  if (!items.length) {
    stream.innerHTML =
      '<div class="stream-empty">此版待編。RSS 訂閱更新後會自動排入；編選稿件可加入 data/' +
      (section === 'news' ? 'news.json' : 'academic.json') +
      '。</div>';
    if (tools) tools.hidden = true;
    return;
  }

  const sources = [
    { id: 'edit', name: '編選' },
    ...(feedsData?.feeds || [])
      .filter((f) => f.section === section)
      .map((f) => ({ id: f.id, name: f.name })),
  ];

  let activeSource = 'all';
  let query = '';
  let limit = 40;

  const chips = $('[data-chips]');
  if (chips) {
    chips.innerHTML = [
      `<button class="chip" type="button" data-source="all" aria-pressed="true">全部 ${items.length}</button>`,
      ...sources.map((s) => {
        const count = items.filter((item) =>
          s.id === 'edit' ? item.kind === 'edit' : item.feedId === s.id
        ).length;
        if (!count) return '';
        return `<button class="chip" type="button" data-source="${esc(s.id)}" aria-pressed="false">${esc(s.name)} ${count}</button>`;
      }),
    ].join('');
    chips.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-source]');
      if (!btn) return;
      activeSource = btn.dataset.source;
      limit = 40;
      $$('.chip', chips).forEach((c) =>
        c.setAttribute('aria-pressed', String(c === btn))
      );
      draw();
    });
  }

  const search = $('[data-search]');
  if (search) {
    search.addEventListener('input', () => {
      query = search.value.trim().toLowerCase();
      limit = 40;
      draw();
    });
  }

  function filtered() {
    return items.filter((item) => {
      if (activeSource === 'edit' && item.kind !== 'edit') return false;
      if (
        activeSource !== 'all' &&
        activeSource !== 'edit' &&
        item.feedId !== activeSource
      )
        return false;
      if (!query) return true;
      const hay = `${item.title || ''} ${item.summary || ''} ${item.source || ''}`.toLowerCase();
      return hay.includes(query);
    });
  }

  function itemHTML(item) {
    const d = shortDate(item.date || item.published);
    const isEdit = item.kind === 'edit';
    const meta = `<p class="si-meta">${isEdit ? '<span class="mark-edit" title="本站編選">編</span>' : ''}<span>${esc(item.source || '')}</span><span class="sep"></span><span>${esc(isEdit ? 'Editor' : 'RSS')}</span><span class="sep"></span><span>${relTime(item.date || item.published)}</span></p>`;
    const summary = item.summary
      ? `<p class="si-sum">${inline(item.summary)}</p>`
      : '';
    return `<article class="stream-item">
      <time class="si-date" datetime="${d.iso || ''}"><span class="d">${d.d || '—'}</span><span class="m">${d.m || ''}</span></time>
      <div>
        ${meta}
        <h3 class="si-title"><a href="${esc(item.url || '#')}" target="_blank" rel="noopener noreferrer">${esc(item.title || '（無題）')}</a></h3>
        ${summary}
      </div>
      <a class="si-link" href="${esc(item.url || '#')}" target="_blank" rel="noopener noreferrer" aria-label="前往原文">↗</a>
    </article>`;
  }

  function draw() {
    const list = filtered();
    stream.innerHTML = list.length
      ? list.slice(0, limit).map(itemHTML).join('')
      : '<div class="stream-empty">沒有符合條件的條目。</div>';
    if (moreBtn) moreBtn.hidden = list.length <= limit;
  }

  if (moreBtn) {
    moreBtn.addEventListener('click', () => {
      limit += 40;
      draw();
    });
  }

  draw();
}

/* ---------------------------------------------------------------- special */

async function renderSpecialIndex() {
  const index = await fetchJSON('special/index.json', { columns: [] });
  const list = $('[data-dossiers]');
  if (!list) return;
  const columns = index?.columns || [];
  if (!columns.length) {
    list.innerHTML = '<p class="empty-note">子欄目正在編排。</p>';
    return;
  }
  list.innerHTML = columns
    .map((col, i) => {
      const tags = (col.tags || [])
        .map((t) => `<span class="tag">${esc(t)}</span>`)
        .join('');
      return `<article class="dossier">
        <div class="dossier-no">${pad(i + 1)}</div>
        <div>
          <h2><a href="special/${esc(col.page)}">${esc(col.title)}</a></h2>
          <p class="subtitle">${esc(col.subtitle || '')}</p>
          <p class="sum">${inline(col.summary || '')}</p>
          <p class="meta">
            <span>更新 ${esc(col.updated || '—')}</span>
            <span>資料截至 ${esc(col.asOf || col.updated || '—')}</span>
            <span>${esc(col.status || '')}</span>
            ${tags}
          </p>
        </div>
        <a class="dossier-arrow" href="special/${esc(col.page)}" aria-label="展卷">→</a>
      </article>`;
    })
    .join('');
}

async function renderArticle() {
  const id = body.dataset.article;
  const [article, index] = await Promise.all([
    fetchJSON(`special/${id}.json`, null),
    fetchJSON('special/index.json', { columns: [] }),
  ]);

  const root = $('.prose[data-article]');
  if (!article) {
    if (root) {
      root.innerHTML =
        '<p class="empty-note">這篇專題尚未就緒，請稍後再訪。</p>';
    }
    return;
  }

  const columns = index?.columns || [];
  const colIndex = columns.findIndex((c) => c.id === id);
  const column = columns[colIndex];
  const no = colIndex >= 0 ? pad(colIndex + 1) : '01';

  document.title = `${article.title} — Wenxuan Xu's Board`;
  const desc = $('meta[name="description"]');
  if (desc) desc.setAttribute('content', plain(article.summary || article.title));

  const set = (sel, value) => {
    const el = $(sel);
    if (el && value) el.textContent = value;
  };
  set('[data-kicker]', `Special News · 子欄目 ${no}`);
  set('[data-article-title]', article.title);
  set('[data-article-sub]', article.subtitle);
  set('[data-article-sum]', article.summary);
  set('[data-crumb-title]', column?.title || article.title);
  set('[data-updated]', article.updated || '—');
  set('[data-asof]', article.asOf || article.updated || '—');
  set('[data-reading]', article.reading || estimateReading(article));
  set('[data-article-note]', article.note || '');
  const noteEl = $('[data-article-note]');
  if (noteEl && article.note) noteEl.hidden = false;

  const tagsEl = $('[data-article-tags]');
  if (tagsEl) {
    tagsEl.innerHTML = (article.tags || [])
      .map((t) => `<span>${esc(t)}</span>`)
      .join('<span class="sep">·</span>');
  }

  const sources = article.sources || [];
  const srcNos = new Map(sources.map((s, i) => [s.id, i + 1]));
  const ctx = { srcNos, toc: [] };
  let h2 = 0;

  const blocks = (article.blocks || [])
    .map((b) => {
      switch (b.type) {
        case 'h2': {
          h2 += 1;
          const n = pad(h2);
          const hid = b.id || `sec-${n}`;
          ctx.toc.push({ id: hid, n, title: plain(b.text) });
          return `<h2 id="${esc(hid)}"><span class="n">${n}</span><span>${inline(b.text, ctx)}</span></h2>`;
        }
        case 'h3': {
          const hid = b.id || '';
          return `<h3${hid ? ` id="${esc(hid)}"` : ''}>${inline(b.text, ctx)}</h3>`;
        }
        case 'p':
          return `<p>${inline(b.text, ctx)}</p>`;
        case 'small':
          return `<p class="small">${inline(b.text, ctx)}</p>`;
        case 'ul':
        case 'ol': {
          const tag = b.type;
          const items = (b.items || [])
            .map((it) => `<li>${inline(it, ctx)}</li>`)
            .join('');
          return `<${tag}>${items}</${tag}>`;
        }
        case 'table': {
          const head = (b.head || [])
            .map((h) => `<th>${inline(h, ctx)}</th>`)
            .join('');
          const rows = (b.rows || [])
            .map(
              (row) =>
                `<tr>${row.map((cell) => `<td>${inline(cell, ctx)}</td>`).join('')}</tr>`
            )
            .join('');
          const note = b.note
            ? `<p class="table-note">${inline(b.note, ctx)}</p>`
            : '';
          const wide = (b.head || []).length >= 4 ? ' table-wrap--wide' : '';
          return `<div class="table-wrap${wide}"><table>${head ? `<thead><tr>${head}</tr></thead>` : ''}<tbody>${rows}</tbody></table></div>${note}`;
        }
        case 'facts': {
          const rows = (b.rows || [])
            .map(
              (r) =>
                `<div class="k">${inline(r.k, ctx)}</div><div class="v">${inline(r.v, ctx)}</div>`
            )
            .join('');
          return `<div class="facts">${rows}</div>`;
        }
        case 'quote': {
          const cite = b.cite ? `<p class="small">— ${inline(b.cite, ctx)}</p>` : '';
          return `<blockquote><p>${inline(b.text, ctx)}</p>${cite}</blockquote>`;
        }
        case 'callout': {
          const paras = (b.body || [])
            .map((p) => `<p>${inline(p, ctx)}</p>`)
            .join('');
          return `<aside class="callout"><p class="label">${esc(b.label || '編者按')}</p>${b.title ? `<p><strong>${inline(b.title, ctx)}</strong></p>` : ''}${paras}</aside>`;
        }
        case 'timeline': {
          const items = (b.items || [])
            .map(
              (it) =>
                `<li><span class="t">${esc(it.date || '')}</span>${it.title ? `<strong>${inline(it.title, ctx)}</strong> ` : ''}${inline(it.text || '', ctx)}</li>`
            )
            .join('');
          return `<ul class="timeline">${items}</ul>`;
        }
        case 'divider':
          return '<hr class="divider">';
        default:
          return '';
      }
    })
    .join('');

  const sourcesHTML = sources
    .map(
      (s, i) => `<li id="src-${i + 1}">
        <div>
          <span class="s-title">${esc(s.title)}</span>
          <span class="s-pub"> · ${esc(s.publisher || '')}</span><br>
          <a class="s-url" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>
          <div class="s-acc">查閱於 ${esc(s.accessed || article.asOf || '—')}</div>
        </div>
      </li>`
    )
    .join('');

  const updates = (article.updates || []).length
    ? `<section class="updates-block"><h2>更新記錄</h2><ul>${article.updates
        .map(
          (u) =>
            `<li><span class="t">${esc(u.date)}</span><span>${inline(u.note)}</span></li>`
        )
        .join('')}</ul></section>`
    : '';

  root.innerHTML = `
    <div class="prose-body">${blocks}</div>
    <section class="sources">
      <h2>資料來源</h2>
      <p class="sub">所有來源均於標注日期查閱；政策與日期以官方頁面即時公佈為準。</p>
      <ol>${sourcesHTML}</ol>
    </section>
    ${updates}
    <nav class="article-nav" data-article-nav></nav>`;

  const tocEl = $('[data-toc]');
  if (tocEl) {
    tocEl.innerHTML = `<h3>目次</h3><ol>${ctx.toc
      .map(
        (t) =>
          `<li><a href="#${esc(t.id)}" data-toc-link="${esc(t.id)}"><span class="n">${t.n}</span><span>${esc(t.title)}</span></a></li>`
      )
      .join('')}</ol>`;
  }

  const nav = $('[data-article-nav]');
  if (nav && columns.length) {
    const prev = colIndex > 0 ? columns[colIndex - 1] : null;
    const next = colIndex > -1 && colIndex < columns.length - 1 ? columns[colIndex + 1] : null;
    nav.innerHTML = `${prev ? `<a href="${esc(prev.page)}">← ${esc(prev.title)}</a>` : '<a href="../special.html">← 專題總目</a>'}${next ? `<a class="next" href="${esc(next.page)}">${esc(next.title)} →</a>` : ''}`;
  }

  scrollSpy();
}

function estimateReading(article) {
  const text = (article.blocks || [])
    .map((b) => {
      if (b.text) return b.text;
      if (b.items) return b.items.join(' ');
      if (b.rows) return b.rows.map((r) => (Array.isArray(r) ? r.join(' ') : `${r.k} ${r.v}`)).join(' ');
      if (b.body) return b.body.join(' ');
      return '';
    })
    .join(' ');
  const chars = plain(text).length;
  const minutes = Math.max(3, Math.round(chars / 350));
  return `約 ${minutes} 分鐘`;
}

function scrollSpy() {
  const links = $$('[data-toc-link]');
  if (!links.length) return;
  const headings = links
    .map((link) => document.getElementById(link.dataset.tocLink))
    .filter(Boolean);
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (!visible.length) return;
      const id = visible[0].target.id;
      links.forEach((l) =>
        l.classList.toggle('active', l.dataset.tocLink === id)
      );
    },
    { rootMargin: '-20% 0px -70% 0px', threshold: 0 }
  );
  headings.forEach((h) => observer.observe(h));
}

/* ---------------------------------------------------------------- feeds */

async function renderFeeds() {
  const [feedsData, cache] = await Promise.all([
    fetchJSON('feeds.json', { feeds: [] }),
    fetchJSON('feed-cache.json', { feeds: [] }),
  ]);
  const tbody = $('[data-feed-rows]');
  if (!tbody) return;
  const feeds = feedsData?.feeds || [];
  if (!feeds.length) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="feed-meta">尚未設定訂閱來源。</td></tr>';
    return;
  }
  tbody.innerHTML = feeds
    .map((feed) => {
      const c = (cache?.feeds || []).find((f) => f.id === feed.id);
      const status = !c ? 'pending' : c.status === 'ok' ? 'ok' : 'error';
      const label =
        status === 'ok'
          ? `${c.count ?? (c.items || []).length} 條`
          : status === 'error'
            ? '抓取失敗'
            : '待抓取';
      const fetched = c?.fetched ? relTime(c.fetched) : '—';
      const title = c?.error ? ` title="${esc(c.error)}"` : '';
      return `<tr>
        <td>
          <span class="feed-name">${esc(feed.name)}</span>
          <a class="feed-url" href="${esc(feed.url)}" target="_blank" rel="noopener noreferrer">${esc(feed.url)}</a>
        </td>
        <td><span class="feed-meta">${feed.section === 'news' ? 'News' : 'Academic'}</span></td>
        <td><span class="status ${status}"${title}>${label}</span></td>
        <td class="feed-meta">${fetched}</td>
        <td><a class="feed-meta" href="${esc(feed.site || feed.url)}" target="_blank" rel="noopener noreferrer">原站 ↗</a></td>
      </tr>`;
    })
    .join('');

  const updated = $('[data-cache-updated]');
  if (updated) {
    updated.textContent = cache?.generated
      ? `快取生成於 ${stamp(cache.generated)}（本地時間）`
      : '快取尚未生成；首次 GitHub Actions 執行後即會出現。';
  }

  const opml = $('[data-opml]');
  if (opml) {
    opml.addEventListener('click', (event) => {
      event.preventDefault();
      const outlines = feeds
        .map(
          (f) =>
            `    <outline text="${esc(f.name)}" title="${esc(f.name)}" type="rss" xmlUrl="${esc(f.url)}" htmlUrl="${esc(f.site || f.url)}"/>`
        )
        .join('\n');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>Wenxuan Xu's Board — Feeds</title></head>\n  <body>\n${outlines}\n  </body>\n</opml>\n`;
      const blob = new Blob([xml], { type: 'text/x-opml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wenxuan-board-feeds.opml';
      a.click();
      URL.revokeObjectURL(url);
    });
  }
}

/* ---------------------------------------------------------------- boot */

setChrome();

const pages = {
  home: renderHome,
  news: () => renderBoard('news'),
  academic: () => renderBoard('academic'),
  special: renderSpecialIndex,
  article: renderArticle,
  feeds: renderFeeds,
};

if (pages[PAGE]) pages[PAGE]();
