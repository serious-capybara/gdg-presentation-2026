# DevFest Cebu 2026 deck: static mirror

Built output (minified) of https://gdg-presentation-2026.vercel.app/, mirrored for study.
No source, no build step. Mirrored 2026-11-26.

Run: `npx serve -s . -l 4173` then open http://localhost:4173
Deploy: `vercel --prod` (vercel.json adds an SPA fallback).

Study tips: DevTools > Network/Performance on slide 2; the unminified view is via Sources > pretty-print on `assets/index-*.js`.
Fonts still load from Google Fonts.

## Docker

```sh
docker compose up -d --build     # http://localhost:8090
PORT=3000 docker compose up -d   # another host port
docker compose down              # stop
```

nginx:alpine serves the static files. Hashed assets are cached for a year, `index.html` and `perf.css` always revalidate, unknown routes fall back to the deck, and missing `/assets/*` files return 404. After pulling a new live build, rerun `docker compose up -d --build`. The opener video lives in `media/opener.mp4` and is mounted into the container, not built into it.

## Companion remote

`http://<host>:8090/companion` (user `admin`, password from the team). Every open deck tab is a session with its own ID (Settings → Session). The companion lists them: **Control** one to drive it (Prev/Next, timer, tap a slide), or **Open here** to mirror it live on your device. Runs through the `relay` container (`relay/relay.mjs`).

## Presenting with sound

Double-click `present.command` on the presenting Mac. It opens the deck full screen in its own Chrome window that is allowed to autoplay video with sound, so the opener plays audibly even when started or reloaded from the companion. In a normal browser tab, click the page once first (or use the "Click for sound" button on the video).
