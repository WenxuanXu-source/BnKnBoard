# Wenxuan Xu's Board

一人之報：新聞、學術動態與長期專題。

- 網址：<https://board.wenxuanxu.uk>
- 主站：<https://www.wenxuanxu.uk>
- 倉庫：`WenxuanXu-source/BnKnBoard`

三個版面：

| 版面 | 頁面 | 內容 |
| --- | --- | --- |
| News | `news.html` | 世界要聞。由訂閱的 RSS 自動填充，也接受編選稿件。 |
| Academic News | `academic-news.html` | 學術動態。期刊、書院、研究機構的 RSS；漢學與早期中國優先。 |
| Special News | `special.html` | 長期彙編的子欄目。區塊式 JSON 長文，附編號來源。 |

## 技術取向

無框架、無構建、無資料庫。瀏覽器直接讀取 `data/` 下的 JSON 渲染頁面；RSS 由 GitHub Actions 定時抓取並寫回倉庫。GitHub Pages 直接發佈倉庫內容（Actions 白名單組裝 `_site/`，不暴露 `scripts/`）。

## 目錄

```
index.html                  報頭與三欄首頁
news.html                   新聞版面
academic-news.html          學術版面
special.html                專題總目
special/*.html              子欄目文章頁（外殼；正文由 JSON 渲染）
feeds.html                  訂閱一覽、OPML 下載、維護說明
about.html                  關於與編輯原則
404.html
assets/css/board.css        設計系統（明暗兩套 token）
assets/js/board.js          渲染器（無依賴）
assets/favicon/             與主站共用的像素人像 icon
data/site.json              站點元資料
data/feeds.json             訂閱清單（手工維護）
data/feed-cache.json        抓取快取（Actions 自動生成）
data/feeds.opml             OPML 匯出（Actions 自動生成）
data/news.json              新聞編選稿件
data/academic.json          學術編選稿件
data/special/index.json     子欄目索引
data/special/<slug>.json    子欄目正文（區塊式）
scripts/fetch-feeds.mjs     抓取 RSS、寫快取與 OPML
scripts/check-data.mjs      校驗 JSON 結構、來源與引用
scripts/serve.mjs           本地預覽伺服器
.github/workflows/          Pages 部署與 RSS 定時抓取
```

## 數據結構

### `data/feeds.json`

```json
{
  "updated": "2026-12-04",
  "feeds": [
    {
      "id": "nri",
      "name": "Needham Research Institute",
      "section": "academic",
      "url": "https://www.nri.cam.ac.uk/feed/",
      "site": "https://www.nri.cam.ac.uk/",
      "language": "en",
      "note": "李約瑟研究所"
    }
  ]
}
```

- `id` 是快取鍵，一經使用不要更改。
- `section` 只接受 `news` 或 `academic`。
- 增刪來源即生效；如要暫時停用可加 `"enabled": false`（保留快取、不再抓取）。
- `scripts/fetch-feeds.mjs` 每三小時執行一次，逐條抓取 RSS/Atom，抽取標題、連結、時間、摘要（截斷 280 字），每來源最多保留 30 條。

### `data/feed-cache.json`（自動生成，勿手改）

```json
{
  "generated": "2026-12-04T08:00:00.000Z",
  "generator": "scripts/fetch-feeds.mjs",
  "feeds": [
    {
      "id": "nri",
      "name": "Needham Research Institute",
      "section": "academic",
      "url": "https://www.nri.cam.ac.uk/feed/",
      "site": "https://www.nri.cam.ac.uk/",
      "status": "ok",
      "error": "",
      "fetched": "2026-12-04T08:00:00.000Z",
      "count": 1,
      "items": [
        {
          "id": "4f2c…",
          "title": "…",
          "url": "https://…",
          "published": "2026-12-01T00:00:00.000Z",
          "summary": "…",
          "author": ""
        }
      ]
    }
  ]
}
```

抓取失敗時保留上一次的 `items`，`status` 記為 `error`，`error` 記原因。內容無變化時腳本不重寫檔案，避免空提交。

### `data/news.json`、`data/academic.json`（編選）

```json
{
  "updated": "2026-12-04",
  "items": [
    {
      "id": "2026-12-04-example",
      "date": "2026-12-04",
      "title": "條目標題",
      "summary": "一兩句摘要。",
      "url": "https://example.com/item",
      "source": "編選"
    }
  ]
}
```

編選條目在版面中帶「編」字方形標記，與 RSS 條目混排、按日期排序。

### `data/special/index.json`

```json
{
  "updated": "2026-12-04",
  "columns": [
    {
      "id": "cambridge-early-china",
      "title": "負笈劍橋",
      "subtitle": "劍橋大學早期中國研究 MPhil 申請彙編",
      "summary": "一段導言。",
      "updated": "2026-12-04",
      "asOf": "2026-12-04",
      "status": "初稿 · 持續更新",
      "tags": ["升學", "漢學"],
      "page": "cambridge-early-china.html",
      "featured": true,
      "highlights": ["首頁四條要點之一", "…"]
    }
  ]
}
```

`page` 指向 `special/` 下的 HTML 外殼；正文在 `data/special/<id>.json`。

### `data/special/<id>.json`（正文）

```json
{
  "title": "文章標題",
  "subtitle": "副題",
  "summary": "導言。",
  "updated": "2026-12-04",
  "asOf": "2026-12-04",
  "note": "編者按（可選）。",
  "tags": ["升學"],
  "blocks": [],
  "sources": [
    {
      "id": "cam-pg",
      "title": "Graduate Admissions — course search",
      "publisher": "University of Cambridge",
      "url": "https://www.postgraduate.study.cam.ac.uk/courses",
      "accessed": "2026-12-04"
    }
  ],
  "updates": [
    { "date": "2026-12-04", "note": "初稿。" }
  ]
}
```

區塊類型（`blocks[]`）：

| type | 欄位 | 用途 |
| --- | --- | --- |
| `h2` | `text`, `id?` | 一級小節；自動編號並收入目次 |
| `h3` | `text`, `id?` | 二級小節 |
| `p` | `text` | 段落；支援行內標記 |
| `small` | `text` | 小字注 |
| `ul` / `ol` | `items[]` | 列表 |
| `table` | `head[]`, `rows[][]`, `note?` | 表格；每行單元格數須與表頭一致 |
| `facts` | `rows[{k,v}]` | 要點卡（項目／內容兩欄） |
| `quote` | `text`, `cite?` | 引文 |
| `callout` | `label`, `title?`, `body[]` | 編者按／提示框 |
| `timeline` | `items[{date,title?,text}]` | 時間線 |
| `divider` | — | 分隔線 |

行內標記：

- `**粗體**`、`*斜體*`、`` `等寬` ``
- `[文字](https://…)` 外部連結
- `[[s:source-id]]` 引用編號，渲染為上標並鏈至文末來源；`source-id` 必須存在

## 撰寫與維護

- 每次改動後執行 `node scripts/check-data.mjs`：檢查 JSON 結構、feed id 唯一性、來源 id 唯一性、引用是否存在、表格欄數、子欄目頁面是否存在。
- 專題的「事實」只採用可核查來源（優先官方）；每條關鍵陳述附 `[[s:…]]`。政策、截止日、金額須注明查閱日期。
- 更新文章時同步調整 `special/index.json` 的 `updated`／`asOf`，並在正文 `updates[]` 追加一行。
- AI 可以協助搜集、起草與翻譯；核對與取捨由編者負責。寧可留白，不急於補齊。

## 本地開發

需要 Node 20+。本機沒有獨立 Node 時，可用 Electron 的 Node 模式：

```bash
export ELECTRON_RUN_AS_NODE=1
ELECTRON="C:/Users/Wenxuan/AppData/Local/Programs/Qoder CN/Qoder CN.exe"

"$ELECTRON" scripts/check-data.mjs
"$ELECTRON" scripts/serve.mjs            # http://127.0.0.1:4173/
```

抓取 RSS（本機需代理）：

```bash
NODE_USE_ENV_PROXY=1 HTTPS_PROXY=http://127.0.0.1:6789 \
  "$ELECTRON" scripts/fetch-feeds.mjs
```

GitHub Actions 環境直接聯網，無需代理。

## 部署

1. 將本文件夾作為獨立倉庫推送（建議 `WenxuanXu-source/BnKnBoard`，public，Pages 免費版要求）。
2. **Settings → Pages → Source** 選 **GitHub Actions**。`pages.yml` 會在每次推送 `main` 時組裝並發佈。
3. 啟用 Actions；`feeds.yml` 每三小時抓取一次 RSS，提交 `data/feed-cache.json` 與 `data/feeds.opml` 後自行重新部署。首次可在 Actions 頁手動 **Run workflow**。
4. DNS：為 `board` 增設 CNAME 指向 `<owner>.github.io`；倉庫內 `CNAME` 已寫 `board.wenxuanxu.uk`。憑證簽發後開啟 **Enforce HTTPS**。
5. 若 `board.wenxuanxu.uk` 解析失敗且 DNS 已設置，檢查代理／DNS 快取（本機 mihomo 可能快取 NXDOMAIN）。

## 設計

承接主站 `www.wenxuanxu.uk` 的設計血脈：冷墨、暖紙、鎏金；像素人像 icon；牌匾為「站名＋域名」兩行。此站刻意降一格：暖紙為底、襯線正文、雙線牌匾、細分割線、等寬小字只作眉批；無圓角卡片、無陰影、無外部字體。明暗兩套 token 見 `assets/css/board.css` 頂部。

## 私隱與版權

無追蹤、無 cookies、無外部字體與腳本；主題偏好只存本機 localStorage。RSS 快取僅存標題、摘要與時間，不鏡像全文；著作權歸原刊所有，點擊即回原站。
