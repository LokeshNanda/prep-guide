# prep-guide

Daily interview-prep trackers as single-file HTML pages. No build step, and no backend unless you turn on the optional sync.

Live: https://lokeshnanda.com/prep-guide/

| Tracker | File | Plan |
|---|---|---|
| DSA Pattern Tracker | `trackers/dsa.html` | 20 weeks, 120 problems |
| SQL Pattern Tracker | `trackers/sql.html` | 16 weeks, 96 questions on a seeded in-browser database |
| PySpark Depth Tracker | `trackers/pyspark.html` | 20 weeks, 120 exercises |
| System Design Tracker | `trackers/system-design.html` | 20 weeks, 120 sessions |
| Kafka Depth Tracker | `trackers/kafka.html` | 16 weeks, 96 labs and drills |

## Using it

Open `index.html` (or the live URL) and pick a tracker. Each one shows a week-by-day matrix,
today's lesson, and a day card where you mark the session done, unaided, or to revisit and
leave a note or attach photos (a whiteboard sketch, a notebook page). Set the start date once in each tracker. The day card tells you whether you are on
track or behind, and offers to shift the start date to match your pace. The home page lists
today's session for every tracker you have opened in that browser (or, with sync on, on any of your devices).

Progress is saved in the browser's local storage, per tracker. To keep several devices in step
automatically, see [Syncing across devices](#syncing-across-devices-optional). To move it by hand to another device or
browser, press **Export** in a tracker, then open the same tracker on the other device and press
**Import**. Import replaces that browser's progress with the file's, after a confirmation. Photos are
included in the export, so expect larger files once you attach some.

Export files are named `<tracker>-progress-<date>-<time>.json`, so several exports can sit in one
folder. Where the file goes depends on the platform:

- **Chrome or Edge on a computer:** a Save As dialog; pick any folder, including a Google Drive or
  iCloud Drive folder synced to that computer.
- **iPhone, iPad or Android:** the share sheet; choose "Save to Files" for iCloud Drive, or the
  Google Drive app if it is installed. The shared file is named `.txt` because phones will not
  share `.json` files; Import accepts both.
- **Safari or Firefox on a computer:** the file lands in Downloads; move it wherever you like.

Import opens the normal file picker on every platform, which on iPhone and iPad includes iCloud
Drive and Google Drive.

## Installing as an app

The site is a Progressive Web App and works offline once opened.

- **Android, Chrome or Edge:** open the live URL and press **Install app** on the home page, or use
  the browser's install option.
- **iPhone or iPad:** open the live URL in Safari, tap Share, then **Add to Home Screen**.

Installed or not, progress still lives in that browser's local storage. Use sync, or Export and
Import, to move it between devices.

## Syncing across devices (optional)

By default each browser keeps its own progress. Sync is off until you set it up, and anyone using
a copy of this site can point it at their own Cloudflare account. Nothing is sent anywhere until
you do, and Export and Import keep working either way. Everything fits in Cloudflare's free tier.

How it works: a small Cloudflare Worker (`sync-worker/`) stores progress, notes and log photos in
a D1 database. The pages talk to the Worker, not to D1 directly, because browsers cannot call the
Cloudflare API and an account API token should never sit in a browser. On each device you enter
two things: the Worker's address and a token you choose.

### 1. Deploy the Worker (once)

Pick a long random token first (a password manager's generator is fine).

With the command line:

```
cd sync-worker
npx wrangler login
npx wrangler d1 create prep-guide-sync     # prints a database_id
```

Paste that `database_id` into `sync-worker/wrangler.toml` (it is an identifier, not a secret), then:

```
npx wrangler deploy                        # prints the Worker address
npx wrangler secret put SYNC_TOKEN         # paste your token when asked
```

Or in the Cloudflare dashboard:

1. Storage & Databases > D1 > create a database named `prep-guide-sync`.
2. Workers & Pages > create a Worker, and replace its code with the contents of `sync-worker/worker.js`.
3. In the Worker's Settings > Bindings, add a D1 binding named `DB` pointing at that database.
4. In Settings > Variables and Secrets, add a secret named `SYNC_TOKEN` with your token.

Opening the Worker address in a browser should show "Prep guide sync is running." The tables are
created automatically on first use.

If you also use the sync from the [notes](https://github.com/LokeshNanda/notes) site, give
prep-guide **its own Worker and database** as above. Do not point it at the notes Worker: the two
sites share browser storage when served from the same domain, and the notes pages would write
prep-guide's rows into it.

### 2. Turn it on, on each device

Start with the device that holds your progress. On the home page, open **Sync between devices**,
enter the Worker address and the token, and press **Save and sync**. For the next device, type the
same two values, or press **Show QR code** and scan it with that device's camera, or press
**Copy setup link** and open that link there. The code and the link both contain the token, so
treat them like a password. On an iPhone or iPad, the home-screen app keeps its own storage,
separate from Safari, so set it up inside the app itself.

### What to expect

- A device syncs when a page opens, shortly after you change something, and when you come back to
  the tab. A tracker that is open redraws when another device's changes arrive (after you leave
  the field you are typing in). Its status line reads "Synced" with the time, or "Sync problem"
  (hover for the reason; the home page panel shows it too).
- Changes merge field by field and the newest one wins: a note typed on a laptop and a day marked
  done on a phone both survive, even for the same day. Two edits to the *same* field (the same
  day's note, say) made before either device synced keep only the later one.
- Progress that existed before sync was turned on is uploaded on first sync. Where two devices
  already disagree, the one connected first wins, which is why you start with the device that
  holds your progress.
- Photos sync too. Each is uploaded once and other devices download it the first time that day's
  log is shown.
- The home page syncs all five trackers, so its cards and Today strip are current without opening
  each tracker.
- **Import** replaces progress, and with sync on that replacement reaches every device.
- Offline, changes are kept in the browser and sent when you are back online.
- Anyone who has the token can read and change your progress, notes and photos, nothing else.
- **Turn off** stops syncing on that device and leaves its progress in place.

## Running locally

Double-click any HTML file, or serve the folder:

```
python -m http.server 8000
```

then open http://localhost:8000/.

## Editing

See `CLAUDE.md` for the file layout, the saved-state contract, and the manual checklist to
run after a change.
