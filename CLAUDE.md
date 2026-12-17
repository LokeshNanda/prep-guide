# prep-guide

Personal interview-prep trackers. Static site, no build step, no backend except the optional,
self-hosted sync Worker. Deployed to GitHub Pages by
`.github/workflows/pages.yml` on every push to `main`. The user site has a custom domain, so it is served
at https://lokeshnanda.com/prep-guide/ and also opened directly from disk.

## Layout

```
index.html                  landing page: one card per tracker, reads each tracker's saved progress
trackers/dsa.html           DSA Pattern Tracker        20 weeks x 6 days = 120   localStorage key "dsa-tracker"
trackers/sql.html           SQL Pattern Tracker        16 weeks x 6 days = 96    localStorage key "sql-tracker"
trackers/pyspark.html       PySpark Depth Tracker      20 weeks x 6 days = 120   localStorage key "pyspark-tracker"
trackers/system-design.html System Design Tracker      20 weeks x 6 days = 120   localStorage key "sd-tracker"
trackers/kafka.html         Kafka Depth Tracker        16 weeks x 6 days = 96    localStorage key "kafka-tracker"
manifest.webmanifest        PWA manifest (name, icons, start_url, shortcuts to each tracker)
sw.js                       service worker: precaches the shell, network-first with cache fallback
sync-worker/                optional Cloudflare Worker + D1 for cross-device sync, deployed separately with wrangler
icons/                      icon.svg is the source; the PNGs are rendered from it
```

## Hard rules

- **One tracker = one self-contained HTML file.** Do not split CSS or JS into shared files.
  The files must keep working when opened via `file://` on a phone or laptop with no server.
- **Never break saved progress.** State is stored in `localStorage` under the key listed above.
  If you change the saved shape, migrate old data on load; never rename a key or drop fields.
- **No new external dependencies** beyond Google Fonts (IBM Plex) and, in `sql.html` only,
  sql.js from cdnjs. Everything else is inline. The sync Worker is not a dependency: it is the
  user's own deployment, and no page contacts it until its address is saved in that browser.
- **Mobile first and dark mode are requirements**, not extras. Every colour is a token on
  `:root`, redefined under `@media (prefers-color-scheme: dark)` and `:root[data-theme="dark"]`.
- **Filenames stay lowercase kebab-case.** `index.html` links to them by relative path.

## Structure inside each tracker (keep this order)

1. `<head>`: meta, title, font link, `<style>` with tokens first, then component styles.
2. `<body>`: nav, header (title, `.sub` line, status, export/import), progress matrix, lesson card,
   week card + day card (each day: check, pills, log with note textarea and photos).
3. `<script>`: `const PLAN = [...]` (the curriculum data), then `LESSONS`/other data arrays,
   then `let state = {start, days:{}, templates:{}, view}` and the logic.

Curriculum edits go in `PLAN` (and `LESSONS` where present). Each week is
`{ph, t, tell, p:[six day titles], ...}`. Day records are keyed `w{week}d{day}` (1-based)
and hold `done`, `unaided`, `revisit`, `note`, plus per-tracker extras. `persisted()` strips
transient fields (`view`, `open`, `hint`/`sol` in SQL, and `sol` in System Design, Kafka and PySpark)
before saving.
- System Design, Kafka and PySpark also have `const SOLUTIONS = [...]` after `LESSONS`: one array
  per week of 6 HTML strings, one per day, shown by the **Solution** toggle on each day row (`.sol`
  panel, `.day.sol-on`). Keep each entry readable in about two minutes; it is a reference answer
  and pointers, not a second lesson. Entries are template literals, so no backticks or `${` inside
  them (write `\${` or use quotes). DSA and SQL do not have this yet.

## Layout rules (phone vs desktop)

- `@media (max-width:700px)` is the phone breakpoint. There, `.wrap` becomes a flex column and
  sections are reordered with `order`: nav, header, week (day card before week card), matrix,
  lesson, then extras (`.method`, `#scard`). Desktop keeps the source order: matrix, lesson, week.
- On phones the lesson `<details>` starts closed; `lessonOpen()` preserves whatever the user set
  across re-renders. Inputs and textareas (including `.sqlbox`) are 16px so iOS does not zoom.
  The done control is 44px and pills 36px tall.
- The matrix keeps its horizontal layout on phones; `scrollMatrixToWeek()` scrolls the viewed
  week into view and a CSS mask fades the edges to signal overflow.
- `#jump` is the fixed "Today" bar (phone only). `renderJump()` reads `currentWeek()` and the
  day's title; day entries are strings in DSA/SQL/PySpark and `[kind, title]` arrays in
  System Design and Kafka, so title lookups must handle both.
- Every tracker has `<nav class="topnav">` with a home link and links to the other four;
  `aria-current="page"` marks the current one. **Add a new tracker to this nav in all files.**

## Schedule status and the home Today strip

- `sched()` compares `counts().done` with sessions scheduled by the start date: `due` is sessions
  before today, `expected` is through today. States: `before`, `on`, `ahead`, `behind`,
  `complete`. Today's own session never counts as missed. `schedEl()` renders the line at the top
  of the day card; on `behind` it offers **Shift start date**, which moves the start forward by the
  smallest number of days that makes `due <= done` (after a confirm). Progress keys never move.
- `renderJump()` also writes `<storage key>:today` to localStorage: `{state, w, d, title, done,
  behind, date}` (or `{state:"before", start}`). `index.html` reads those five keys to build the
  Today strip; a tracker that has never been opened in that browser shows "Open once…". These
  keys are not part of export/import (`persisted()` ignores them).
- Links from the strip use `#today`; a tracker with that hash switches to the current week and
  scrolls to today's row on load.

## Colour tokens

- Light mode `--done` is `#1A7F50` and `--warn` `#AD5412` (both >= 4.5:1 on white for 13px text).
  Dark values are unchanged. PySpark keeps its purple `--warn`.
- SQL's accent is purple (`#7A3FBF` / soft `#EFE4FA`, dark `#C39BFF` / `#33234F`) in the tracker,
  its `theme-color`, and the `--sql` tokens on the home page. DSA stays blue.
- `--dotline` is the hairline on empty matrix dots (`#8F98A6` light, `#66727F` dark); done and
  revisit dots clear it.

## Photos in the log

- Each day's log has **Add photo** (`<input type="file" accept="image/*">`, no `capture` so phones
  offer camera or gallery). `shrinkImage()` resizes to max 1280px JPEG q0.82 via canvas.
- Blobs live in IndexedDB `<storage key>-photos`, store `photos`, keyed by
  `w{w}d{d}-<base36 time>`. State only holds `days[k].imgs = [{id, ts}]`, so `localStorage`
  stays small. `PHOTO_LIMIT` is 6 per day. `renderPhotos()` draws thumbnails (object URLs,
  revoked on re-render) with a remove button and a lightbox (`#lightbox`, `[hidden]` rule needed
  because the element has `display:grid`).
- `updateToggleLabel()` appends " · N photos" to whatever the tracker's own toggle text is
  (DSA/PySpark/SD/Kafka say Log, SQL says Open).
- Export `format:2` adds `photos: {id: dataURL}`; `importPhotos()` writes them back to IndexedDB
  after the state import. Old `format:1` files import fine (no photos).
- Photos are per device until exported or synced; a thumbnail whose blob is missing shows "Not on this
  device".

## Saving, export and import

- `save()` debounces `saveNow()`, which writes the tracker's state to `localStorage` and then calls
  `Sync.touch()` (a no-op unless sync is configured). There is no artifact runtime; the page must
  never reference `window.claude`.
- **Export** builds `{tracker, format:1, exportedAt, ...persisted()}` and saves it as
  `<tracker>-progress-YYYY-MM-DD-HHMM.json` (local time). Destination is chosen by the platform:
  desktop Chrome/Edge get a native Save As dialog (`showSaveFilePicker`, any folder including a
  Google Drive or iCloud Drive sync folder); iPhone/iPad/Android get the share sheet
  (`navigator.share` with a file: "Save to Files" is iCloud Drive, the Drive app if installed);
  everything else gets a plain Blob download. User cancel (`AbortError`) is silent; other errors
  fall through to the next method. Direct Drive/iCloud APIs are out of scope (they need OAuth apps).
  **The shared file is named `.txt` with type `text/plain`**: Chromium's Web Share allowlist
  (`kPermitted` in `share_service_impl.cc`) includes `.txt` but not `.json`, and `canShare` returns
  false for disallowed types, which silently drops to the download path.
- **Import** opens a file picker (accepts `.json` and `.txt`), parses the JSON, checks it has a `days` object and that
  `tracker` matches this page, shows a confirm with done counts and export date, then
  **replaces** the saved state (no merge: days carry no timestamps, so merging could resurrect
  stale entries). Files without a `tracker` field are accepted.
- Status line: "Saved in this browser" by default ("Synced h:mm" or "Sync problem: saved in this
  browser" when sync is configured), "Exported …" / "Imported …" after a transfer,
  "Couldn't save in this browser" if `localStorage` throws (private mode, quota).

## Sync (optional, Cloudflare Worker + D1)

- Modelled on the notes repo. `sync-worker/worker.js` is one POST endpoint guarded by a
  `SYNC_TOKEN` secret: `{entries, stores}` upserts fields where the incoming `t` is newer and
  returns every row of the requested stores; `{photo:{op:"put"|"get"|"del", s, id, v}}` stores a
  photo as a data URL (max 1.9M chars, a D1 row is 2 MB). Tables `entries` and `photos` are created
  on first use. It must stay a separate Worker and database from notes-sync: both sites share the
  lokeshnanda.com origin, and the notes client writes every row it receives into localStorage.
- **The `const Sync=(()=>{...})()` block is identical in `index.html` and all five trackers**
  (hard rule: no shared JS files). Change one copy, then copy it to the other five. It reads
  `SYNC_STORES`, defined just above it: `[STORE_KEY, STORE_KEY+":today"]` in a tracker, all ten
  keys on the home page.
- It works purely on `localStorage`: `note(store)` diffs the saved JSON against
  `prep-sync:meta:<store>` (`{field: {t, v, x: deleted, d: unsent}}`), `sync()` posts the unsent
  fields, `merge()` folds the answer in and `apply()` writes the saved JSON back. Fields are paths
  up to three levels deep, each segment `encodeURIComponent`-ed: `start`, `templates/w3`,
  `days/w3d2/note`. `updatedAt` is never synced. Data that predates sync is adopted with `t = 1`,
  so the server's copy wins ties (first device connected wins).
- Other keys: `prep-sync:config` (`{url, token}`), `prep-sync:status`, and
  `prep-sync:photos:<store>` (ids already on the server). None are part of export/import.
- Tracker glue sits right after the block: `Sync.hooks.flush` saves a pending debounce before a
  diff; `hooks.changed` calls `syncAdopt()`, which reloads `state` from localStorage while keeping
  the per-device fields (`open`, `hint`, `sol`, `view`) and deletes local blobs of photos removed
  elsewhere; `syncRender()` postpones `render()` until blur if the user is typing;
  `hooks.after` runs `syncPhotosUp()`; `renderPhotos()` falls back to `syncPhotoGet()` when a blob
  is missing. A `storage` listener adopts changes merged by another tab (only when sync is on).
- If a tracker gains a new transient day field, add it to the list in `syncAdopt()` as well as
  `persisted()`. Never call `saveNow()` when nothing changed: it would persist the default
  `start` date on a fresh device and upload it.
- The home page holds the settings panel (`#sync`), the `#sync=` setup-link handler, and an inline
  QR generator (`PrepQR`, copied from notes' `tools/qr.js`). Syncs run on load, 1.5 s after a
  change, on tab return, on `online`, and (with `keepalive`) when the tab is hidden.
- To test: `npx wrangler dev --var SYNC_TOKEN:test` in `sync-worker/`, serve the repo, and connect
  two browser profiles to `http://127.0.0.1:8787/` (plain http is allowed for localhost only).

## PWA

- Every page links `manifest.webmanifest`, sets `theme-color` and the Apple meta tags, and registers
  `sw.js` (root scope) only when served over http(s); `file://` skips it.
- `sw.js` precaches the `SHELL` list on install. **When you add a tracker, add it to `SHELL`** and
  to the manifest `shortcuts`. Same-origin requests are network-first, so a push reaches users on
  their next online load without bumping `CACHE`; bump it only to purge stale entries. Same-origin
  fetches pass `cache: "no-cache"` (and the precache uses `cache: "reload"`) because GitHub Pages
  serves `Cache-Control: max-age=600`, and a plain `fetch()` inside the worker would otherwise return
  the browser's HTTP-cached copy for up to 10 minutes after a deploy.
- Icons: edit `icons/icon.svg`, then re-render the PNGs (512, 192, 180 for Apple, and a 512
  maskable with the artwork inside the central 80%). A headless-browser screenshot of the SVG works.
- The index shows an "Install app" button when the browser fires `beforeinstallprompt` (Chrome,
  Edge, Android) and an "Add to Home Screen" hint on iOS, which has no prompt API.

## Verifying a change

There are no automated tests. Open the changed file in a browser (or `python -m http.server`
from the repo root and visit `/index.html`) and check:

1. No console errors on load, and no request to any sync address when sync is not configured.
2. Light and dark modes both render.
3. Mark a day done, reload, and confirm it persisted.
4. Export, clear local storage, import the file, and confirm the progress comes back.
5. With the local server stopped, reload: the page must still load from the service worker.
6. Narrow the window to ~375px and confirm no horizontal scroll.

## Commits

Plain messages, no co-author trailers (see global CLAUDE.md).
