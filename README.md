# GDG DevFest Cebu 2026 — Interactive Presentation

The main codebase for the **GDG DevFest Cebu 2026** interactive stage presentation by **[gdg-cebu](https://github.com/gdg-cebu)**, built with React, TypeScript, Vite, Tailwind CSS, WebGL2 shaders, and Glisse Liquid Glass UI.

## Overview

- **Main Presentation (`src/`)**: Auto-discovered slides featuring animated WebGL2 backgrounds (`GradientWaves`, `Grainient`), Liquid Glass cards, vertical agenda carousel, 3D speaker depth showcase (`DepthCarousel` + `RefineFrame`), and sponsor marquee (`LogoLoop`).
- **Presenter Controls & Automation**: Multi-workflow automation loops, responsive aspect-ratio switching (`Auto`, `16:9`, `4:3`), global keyboard shortcuts (`Ctrl+Shift+0–Z` to jump slides, `Ctrl+Alt+0–Z` to switch automations), and **1080p–8K MP4 video export**.
- **Enhanced Controller Edition (`gdg-devfest26-presentation-enhanced/`)**: An enhanced controller variant contributed by [`@pointlessduffin-21`](https://github.com/pointlessduffin-21).

## Quick Start

```bash
npm install
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local development server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Run Oxlint across the codebase |
| `npm run preview` | Preview the production build |

## Organization & Contributors

- **[gdg-cebu](https://github.com/gdg-cebu)** — Official GDG Cebu GitHub organization
- **[@dr.capybara](https://github.com/dr-capybara)** (`dr.capybara`) — Main interactive presentation, shaders, slide animations, automation, and MP4 exporter
- **[@pointlessduffin-21](https://github.com/pointlessduffin-21)** (`pointlessduffin-21`) — Enhanced controller edition (`gdg-devfest26-presentation-enhanced/`)
