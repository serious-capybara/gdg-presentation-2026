# HANDOFF: DevFest Cebu 2026 deck perf work

## Project
Static mirror of https://gdg-presentation-2026.vercel.app/ (minified Vite/React build, 4 slides, gsap + motion, WebGL canvases, "glisse" liquid-glass SVG lens filters). Goal: >=60fps on every slide, esp. Retina (DPR 2) on M1 Air / M4 Pro.
Run: `docker compose up -d --build` -> http://localhost:8090 (or `npx serve -s . -l 4173`). Deploy: `vercel --prod`.

## Implemented
- Mirror of index.html, icon.png, assets/*.png, bundle.
- Bundle `assets/index-C8YrFrjg.js` / `index-CuPe9W6t.css` (live build of 2026-11-27, adds slide 4 "Made Possible By" with 5 WebGL curl-sticker canvases and 17 new SVG/PNG assets).
- `reference/index-C8YrFrjg.original.js`: pristine bundle for diffing.
- `assets/perf.css` (linked in index.html): `[style*="glisse-lens"]{filter:none!important}` kills the two full-screen SVG feDisplacementMap filters.
- Two one-token bundle patches in the bundle (originally `index-Cgy4PvXk.js`, now `index-C8YrFrjg.js`):
  - gradient-waves default `dpr:A=2` -> `dpr:A=.5`
  - grainient canvas `Math.min(r.dpr||window.devicePixelRatio||1,2)` -> `Math.min(r.dpr||.5,2)`

## Graphics settings (added later)
Settings modal now has a Graphics row: Low / Medium / High / Custom (Custom adds Liquid glass On/Off + Render resolution 0.5x/0.75x/1x/Native). Stored in `localStorage.gfx`, default Low.
- Presets: Low = lens off, 0.5x. Medium = lens off, 1x. High = lens on, native (cap 2).
- Wiring: inline script in index.html sets `window.__gfx` + `html[data-lens]`; `assets/perf.css` gates the lens filter on `data-lens="on"`; bundle component `PerfGraphics` (inserted before `function hC(`) renders the UI; gradient-waves reads `window.__gfx.res` every frame, grainient listens to a `gfx` window event. Sticker canvases (slide 4) also use `window.__gfx.res` (`u.ratio=Math.min(window.__gfx.res,2)`) and re-size on the `gfx` event. Button component is `Gt` in this build (was `Jt`). Re-apply these string patches if the bundle hash changes (original in `reference/`).
- Headless FPS with modal closed: Low 118-120, Medium 100-120, High 15-43 (lens on is the cost; slide 2 worst at 15).

## Measurements (headless Chromium, DPR 2, rAF)
| Slide | Before | After |
|---|---|---|
| 1 | 42 fps | 120 (p95 9.3ms) |
| 2 (Program Agenda) | 17 fps | 120 (p95 9.1ms) |
| 3 | 43 fps | 120 (p95 8.7ms) |
Elimination tests: lens filters were the biggest cost, full-res canvases second. backdrop-filter, drop-shadow and blur were negligible.

## Measurements, build C8YrFrjg (Chromium channel, Metal GPU, DPR 2, 60Hz cap)
| Slide | Live original | Mirror (Low) |
|---|---|---|
| 1 | 60 (p95 16.7ms) | 60 (p95 16.8ms) |
| 2 | 20 (p95 66.8ms) | 60 (p95 16.8ms) |
| 3 | 60 (p95 33.3ms) | 60 (p95 16.7ms) |
| 4 (new) | 60 (p95 16.8ms) | 60 (p95 16.8ms) |
Use `channel: 'chromium'` for fps checks: the default headless shell reported 10 fps on slide 4 for both builds, which does not reflect real GPU behaviour.

## Build CEftH8yW (2026-11-28, current)
Live site moved to a code-split rolldown build: `index-CEftH8yW.js` loads `slides-DS-rytE7.js` (all deck code) plus react/client/App/ExportStageApp chunks and `slides-*.css`/`src-*.css`. `html[data-theme=dark]`. Settings modal redesigned (Workflows / Sticky Keys tabs).
- Patches now live in `assets/slides-DS-rytE7.js` (pristine copy: `reference/slides-DS-rytE7.original.js`). Names in this build: React `o`, JSX `a`, button `Po`, waves fn `MT`, grainient resize `ee`, sticker resize `ae/ie`. `PerfGraphics` is a strip inserted after the modal header (before `w===\`workflows\``).
- New cost: glass surfaces (`.lg-glass`) refract with `backdrop-filter: blur(2px) url(#glisse-backdrop-*) saturate(1.5)`. On the 4 animated agenda cards (slide 2) that measured 12-15 fps. `assets/perf.css` strips the url() from non-button `.lg-glass` unless Liquid glass is on; `.lg-button` controls keep refraction always.
- Measured (Chromium channel, Metal, DPR 2): live 60/15/60/60 (slide 3 p95 33ms); mirror Low 60/60/60/60, p95 ≤16.8ms.

### Extreme / "CAN IT RUN LIQUID GLASS?" (2026-11-28)
Why the new build looks weaker: build C8YrFrjg tagged the 4 slide backgrounds and the slide stage with `data-glisse-backdrop`, so glass used the full-screen lens (`filter:url(#glisse-lens-*)`) that bends everything. Build CEftH8yW dropped those tags, so glass falls back to per-element `backdrop-filter:url(#glisse-backdrop-*)` over a smooth gradient (same displacement scale 230, barely visible).
- `localStorage.gfx.lens` is now `off | on | extreme` (old booleans migrate in the index.html boot script). `html[data-lens]` mirrors it.
- `extreme` re-adds `data-glisse-backdrop` (4 wave wrappers in `slides-DS-rytE7.js`, stage div in `App-CkDSk4mY.js`). Glass decides its mode at mount, so switching in or out of extreme reloads the page.
- Presets: Low off/.5, Medium off/1, High on/native, "CAN IT RUN LIQUID GLASS?" extreme/native. Custom: Liquid glass Off/On/Extreme.
- Measured slide 2: Low/Medium 60, High 15, Extreme 15 (2 lens wrappers, matches old build). Other slides 60.
- nginx: JS/CSS are patched in place under hashed names, so they revalidate (no-cache). Only images are immutable.

### Registration countdown + cache-busting (2026-11-28)
- Slide 0 `0 · Registration` (`RegPage`, registered as `../pages/0/index.tsx` in front of `IO`): full-page "Program starts in" countdown to the Program start time (D/H/M/S glass cards), subtitle "<date> · Registration opens <time> | Registration is open · Program starts <time>". At zero it shows `/media/opener.mp4` over the whole slide and plays it (with sound once the presenter has clicked the page, otherwise muted). Countdown Off removes the slide (page reloads); slide numbers shift by one while it's on.
- `media/opener.mp4` is a hard link to `~/Downloads/[External] DevFest Opener Video.mp4` (1.4 GB, 4K H.264, 3:15). It is NOT in the image: compose bind-mounts `./media` read-only.
- Configurable in Settings (Countdown row: Off/On, Registration and Program start datetime-local). Stored in `localStorage.countdown`, loaded by the index.html boot script into `window.__cd` (invalid values fall back to 2026-11-29 12:30 / 13:00 device-local time); changes fire a `countdown` window event.
- Patched chunks are renamed `<name>-p<hash>.js` (slides, App, ExportStageApp, index entry) so browsers can't reuse stale copies. After ANY edit to them run `python3 rehash.py`, then `docker compose up -d --build`.

### Speaker + ice breaker slides, labels (2026-11-28)
- The "Meet Our Speakers" carousel (page 3, `ZD`) is replaced by one `SpeakerSlide` per speaker (`SPK` = [QD index, kind, time, agenda topic], registry keys `3-1`..`3-6`, agenda order). Topics follow the agenda; QD had Thu Ya with Ralph's title. "Comminity" is corrected at render time.
- One `IceSlide` title card ("Ice Breaker", centered, no questions: the ice breakers themselves are videos), registry key `2a`, right after the agenda.
- Slide labels are numbered by position in `IO` (hard-coded "1." / "2 ·" prefixes stripped), e.g. "6 · Keynote: Mark Robin".
- Deck order: Countdown, Main Hall, Program Agenda, Ice Breaker, Keynote Mark Robin, Talks/Code Labs (Thu Ya, Dorrel, Ralph, Joshua, TJ), Our Sponsor. All 60 fps at Low.

### Program-aligned deck, Timer, Companion (2026-11-28)
- Deck order comes from `DECK()` in the slides chunk (17 slides, program sheet order, each with `at` start time): Countdown 12:30, Main Hall 1:00 (+ theme line), Program Agenda, Ice Breaker, Keynote Mark 1:10, Talk Thu Ya 1:30 (Joining virtually), Talk Dorell James Galang 2:00, Code Lab 1 Ralph 2:20, Group Photo 3:30, Snacks 3:40 (back-in countdown), Ice Breaker 4:00, Code Lab 2 Joshua De Guzman 4:05, Tea Break 5:15 (back-in countdown), Talk TJ 5:25, Open Floor 6:15 (GDE photos), Closing 6:30, Our Sponsor. Break copy lives in `BRK`, speaker data in `SPK`.
- Agenda (`oD`) gained Group Photo 3:30 and Ice Breaker 4:00.
- Automations removed from Settings (hidden via perf.css: tabs, workflow content, JSON import/export, Play automation). Replaced by **Timer**: Manual | Automatic (All slides | Specific slides). Stored in `localStorage.timer`. A 1 s global clock jumps once per scheduled start (event date = Countdown "Program start" date); manual moves in between are kept. It never cuts the opener: it holds while the countdown slide is in its first 4 min after start and until the video ends. The opener only plays within 4 min of start (reloads later don't replay it).
- **Companion** at `/companion` (basic auth, user `admin`, APR1 hash in `companion.htpasswd`; to change: `openssl passwd -apr1 | sed 's/^/admin:/' > companion.htpasswd`, then rebuild). Every open deck tab is a **session** with its own 8-char id (`sessionStorage.deck-sid`, survives reloads, shown in Settings → Session). The companion lists live sessions (id, browser/OS, current slide, since; closed tabs show offline for 30 s), **Control** picks which one Prev/Next/Timer/Program drive, **Open here** opens `/?follow=<id>`: a mirror that follows that session live via the authenticated `/companion/api/follow` stream (no login = no mirror; mirrors don't register as sessions or run the timer). Relay (`relay/relay.mjs`, node:22-alpine, no deps): deck `GET /deck-api/events?sid=` + `POST /deck-api/state?sid=` (open; a deck can only report its own state); companion `GET /companion/api/events`, `GET /companion/api/follow?sid=`, `POST /companion/api/cmd` {sid,type} (auth, JSON only). Caps: 64 sessions, 4 streams per session, 32 companions, 16 followers per session, 64 KB bodies. Docker Desktop hides client IPs, so none are shown.

### Companion settings, slide order, logos (2026-11-28)
- Slides have stable keys (`countdown`, `mainhall`, `agenda`, `ice-1`, `spk-0..5`, `brk-0..4`, `ice-2`, `sponsor`). A custom order is saved in `localStorage.order` (keys); `DECK()` applies it, unknown/new slides keep their place at the end. Timer "specific" ids are now keys, and Automatic picks the latest scheduled start regardless of order.
- Shared setters `window.__setGfx / __setCd / __setTimer / __setOrder` are used by both Settings and the companion (`{type:'settings', gfx|cd|timer|order}`, strictly validated in the relay). Changing Extreme, the countdown slide or the order reloads that deck.
- Settings shows "Now showing" on the Session row and has a Slide order editor (↑/↓, Apply, Reset). The companion has the same Settings (per selected session), a Slide order card and "Now showing" badges.
- JetBrains sponsor card: official white logo from github.com/JetBrains/logos (`web/jetbrains/jetbrains-white.svg`) rendered to `assets/jetbrains-white-ffabc79f.png` (2384×512). Zero-Ten Park card uses the plain PNG (`assets/zero-ten-park-15af89f9.png`); the SVG wrapper's repeating pattern drew a sliver of the "P" beside the "K".

### Keynote opener, Meet slide (2026-11-28)
- Keynote block is three slides: `spk-0` Keynote: Mark Robin (1:10), `opener` GDG Video (`VideoSlide`, plays `/media/opener.mp4` full screen; on end or click it goes to the next slide), `spk-0b` Keynote: Mark Robin again. The countdown slide still plays the same opener at program start. Timer tie-break: with equal start times the earlier slide wins.
- `meet-thuya` slide right after Thu Ya's talk: "Join on Google Meet", link https://bit.ly/devfest-meet (redirects to meet.google.com/cvi-zujx-jnm on 2026-11-29; `MEET` constant) and QR `assets/meet-bitly-3fc9139e.svg` (generated with the `qrcode` npm package, build-time only; verified by scanning a screenshot). To change the link, regenerate the SVG and update `MEET`.
- Open Floor GDE photos: bottom-anchored at 88% height so heads aren't clipped by the circle.

### Companion redesign: tabs, hide, edit, drag (2026-11-28)
- `/companion` is now four tabs (Live, Slides, Settings, Sessions) with a bottom tab bar; the header chip shows the controlled session.
- Slides tab works on a local draft (order, hidden, text edits) and sends one `settings` command `{order, hidden, edits}`; the deck saves `localStorage.order/hidden/edits` and reloads once (`window.__setSlides`). Drag uses pointer events on window (mouse + touch, auto-scroll near edges); the handle also takes ↑/↓. At least one slide must stay visible.
- Editable slides expose base text as `fields` in the deck catalog (`window.__catalog`, reported in state): speakers {heading, text, name} (spk-0b shares spk-0's edits), breaks {heading, text}, ice breakers {heading}, Meet {heading, text}. Overrides live in `ED(key)`; the relay validates them (known fields, ≤200 chars, ≤40 slides) and they render as text only.
- Decks opened before this build don't report the catalog: reload them (Sessions → Reload, or Cmd+R once).

### Opener audio (2026-11-28)
- The opener file has stereo AAC audio. Browsers only allow autoplay WITH sound after a click/key press on that tab; remote starts (companion) and remote reloads have none, so the video falls back to muted.
- `OpVideo` (used by the GDG Video slide and the countdown at program start) shows a "🔇 Click for sound" button when muted; a click on the video unmutes instead of skipping, then skips as before.
- The file ends cleanly (music fades out around 191.5 s of 195.5 s; last frame is a bright end card). `OpVideo` fades to black over 0.8 s at the end (or on skip) before handing over, instead of a hard cut to the dark keynote. The countdown's opener, once started, plays to the end even if it began late (it used to be removed 4 min after program start).
- `present.command` (double-click) opens the deck in a separate Chrome profile with `--autoplay-policy=no-user-gesture-required` and fullscreen, so audio plays with no click at all, even after remote reloads.

### Companion video controls + run-of-show helpers (2026-11-29)
- The deck reports the on-screen video (`video: {t, d, paused, muted}`, half-second steps) in its state; the companion Live tab shows a "Video on screen" card: draggable progress bar (seek), play/pause, ±10 s, and a hint when it's muted on the projector. Command `{type:'video', action:'seek'|'play'|'pause', t}` (relay-validated). Remote play without a click on the projector falls back to muted (browser rule).
- Live tab shows the current slot against the program ("Slot 1:10 – 1:30 PM · 15 min left" / "running 5 min over" in red), from the slides' scheduled times and the countdown's event date; it refreshes every second.
- Laptop shortcuts on the companion: → / PageDown / Space = next, ← / PageUp = previous (ignored while typing or on a control). Prev/Next give a short vibration on phones.

- 2026-11-29: the 5:15 PM Tea Break slot is now an Ice Breaker (`ice-3`, replaces `brk-2` in `DECK()`; agenda entry renamed). Decks with a custom saved order put the new slide at the end: use Reset order in the companion's Slides tab.

- 2026-11-29: `mainhall-still` "Main Hall (frozen)" after Group Photo: `StillSlide` shows a 3840×2160 snapshot of Main Hall (`assets/mainhall-still-*.jpg`, captured at the High preset with the control bar hidden), so nothing animates during the group photo. Re-capture it if Main Hall changes.

### 2026-11-29: credits slides, frozen Main Hall, times, automations, fullscreen
- After Dorell's talk: `credits` ("Use Cloud Credits", page 1 of the GDG credits PDF in deck style, `CRED` constant, QR -> https://bit.ly/devfest-credits) and `credits-how` (PDF pages 2-7 crossfading every 5 s like a short video with story-style progress, link + QR on the right). Assets `assets/credits-*`.
- `mainhall-still` is now the real Main Hall component in a `frozen` mode (`eE({frozen})`: waves paused, no bobbing/float/shine/pill cycling), so it's responsive; the 4K screenshot is gone.
- Teleperformance: `assets/teleperformance-white-*.png` (user's logo with the wordmark recolored white) on the sponsor card and in the logo strip.
- Timer **Interval** mode (deck Settings + companion Settings): `{mode:'interval', every: 3–3600 s, loop: bool}`. Advances one slide every N s; at the last slide loops to slide 1 (or stops). Manual moves restart the count; a playing video holds it. Tick is 250 ms.
- Reloads keep the current slide: on `pagehide` the deck saves `{k:key,i:index}` to `sessionStorage.deck-at` and reopens that key after boot (falls back to the old index if the slide was hidden). Covers order/edit/hide/time changes, Extreme/countdown toggles, companion Reload and F5. Mirrors skip it.
- Times: `localStorage.times` {key: "h:mm AM/PM" | ""} overrides each slide's scheduled start; ends are computed from the next scheduled slide (`window.__times`), driving speaker/break time pills, "We're back in" countdowns, the automatic timer and the companion slot readout. Edited in the companion's slide editor.
- Automations: the deck's original workflow engine (`y()` hook) is exposed as `window.__wf`; workflows are saved to `localStorage.workflows` (the engine's own export JSON) and restored on load. Companion "Auto" tab: list/select/remove, play/pause/stop, upload JSON (≤60 KB, same format as the deck's old export), download JSON, and a step builder (slide, seconds, repeat; Edit replaces the selected one). Relay command `{type:'wf', action}`.
- `ui.controls` hidden/shown (`localStorage.ui`, `html[data-controls]`): hides the deck's on-screen control bar; companion Settings.
- Fullscreen: companion Live tab button. Chrome only allows fullscreen from a click on the deck tab, so the deck tries and otherwise enters fullscreen on the next click/key there; it re-arms after reloads (`sessionStorage.deck-fs`). `present.command` launches Chrome in kiosk mode (true fullscreen, survives reloads, autoplay with sound); quit with Cmd+Q. It must pass `--no-first-run --no-default-browser-check`: on a fresh profile Chrome otherwise opens its welcome flow and never loads the deck (verified over CDP: no page target). It also closes a previous presenter instance first (profile lock). Since 2026-11-29 it opens an app window (`--app`, `--start-fullscreen`) with `--remote-debugging-port=9229` (127.0.0.1) and starts `present-helper.mjs` (node, no deps): the deck sets `window.__wantFs` when the companion asks for fullscreen, and the helper supplies the trusted key press (F15 via CDP `Input.dispatchKeyEvent`) Chrome requires, so the companion's Fullscreen button toggles real fullscreen; it starts fullscreen and re-enters after reloads. Helper log: `~/.devfest-present-chrome.helper.log`; it exits when that Chrome closes.

- Companion Slides tab is a PowerPoint-style slide sorter: thumbnail grid (`assets/thumbs/<key>.jpg`, made by `node make-thumbs.cjs <dir with node_modules/playwright>`; re-run after changing slides), 2-D drag to reorder (starts after an 8 px move so taps/double-clicks work), 👁/✎ on each card, ✎ opens a `<dialog>` editor (time + text), double-click shows the slide, size slider (remembered). Full width on laptops.

## State
Works in headless. NOT yet verified: on a real M1 Air, side-by-side visual diff vs the original, MP4 export, fullscreen/aspect-ratio. Nothing committed; not a git repo.

## Next steps
1. User confirms 60fps on the M1 Air.
2. Screenshot-diff slides vs the live site (lens removal may lose refraction on the control bar; canvas at 0.5x may look soft).
3. If the lens look is wanted: re-apply it only on small glass elements, or at reduced resolution.
4. Smoke-test MP4 export.
5. Open idea: Swift/Metal/MetalFX port. See the feasibility notes in chat. Recommendation was to stay on the web build.

## Gotchas
- Headless fps is a relative proxy (120 = rAF cap), not M1 truth.
- Bundle is minified; patches are string-exact and asserted to match once. Re-apply if the bundle hash changes.
- Fonts still load from Google Fonts.
