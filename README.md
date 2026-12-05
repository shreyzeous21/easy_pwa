# easy-pwa-setup

[![npm version](https://img.shields.io/npm/v/easy-pwa-setup.svg)](https://www.npmjs.com/package/easy-pwa-setup)
[![license](https://img.shields.io/npm/l/easy-pwa-setup.svg)](LICENSE)
[![node](https://img.shields.io/node/v/easy-pwa-setup.svg)](package.json)
[![CI](https://github.com/shreyzeous21/easy_pwa/actions/workflows/ci.yml/badge.svg)](https://github.com/shreyzeous21/easy_pwa/actions/workflows/ci.yml)

Add an installable, offline-ready PWA to **Next.js (App Router)**, **Next.js (Pages Router)**, or **React (Vite)** with one command.

It writes the manifest, icons, service worker and offline page into your project, then wires up registration for your framework — no config files, no runtime dependency, no lock-in. Generated files are plain code you own.

```bash
npx easy-pwa-setup init
```

## Demo

![easy-pwa-setup demo](assets/demo.gif)

[Watch the full-quality video (MP4)](assets/demo.mp4)

## Why

Making an app installable means getting a surprising number of details right: PNG icons at the right sizes, a maskable icon, a manifest with the right `start_url` and `scope`, a service worker with sane caching, an offline fallback, and registration that runs at the right time. `easy-pwa-setup` does all of that once, in the shape your framework expects.

## Install

```bash
# in your project root
npm install --save-dev easy-pwa-setup
npx easy-pwa-setup init
```

Or skip the install and run it directly:

```bash
npx easy-pwa-setup init
```

Then start your dev server. Open DevTools → **Application → Manifest** and you should see the app, its icons, and an install prompt on supported browsers.

In a monorepo, run the command inside the app package or point it at one:
`npx easy-pwa-setup init apps/web`. The tool reads the nearest `package.json`; it does not crawl workspace roots.

## Next.js App Router

```bash
npx easy-pwa-setup init
```

Detected automatically from `next` in `package.json` and `app/layout.tsx` (or `src/app/layout.tsx`).

**Creates** `app/easy-pwa.tsx` — a client component that registers the service worker and renders the manifest tags.

**Patches** your root layout:

```tsx
import EasyPWA from "./easy-pwa";
import type { Metadata } from "next";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <EasyPWA />
      </body>
    </html>
  );
}
```

Nothing else to do — the install prompt is available as soon as the dev server is running.

## Next.js Pages Router

```bash
npx easy-pwa-setup init
```

Detected automatically from `next` in `package.json` and a `pages/` or `src/pages/` directory.

**Creates** `components/EasyPWA.tsx` (or `src/components/EasyPWA.tsx`) — the same client component, ready to render once. It uses `next/head`, so the manifest tags are emitted in `<head>`.

Pages Router can't be patched safely without guessing how your `_app` is shaped, so the CLI prints the exact change:

```tsx
import EasyPWA from "../components/EasyPWA";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <EasyPWA />
      <Component {...pageProps} />
    </>
  );
}
```

## React (Vite)

```bash
npx easy-pwa-setup init
```

Detected automatically from `vite` in `package.json`.

**Creates** `src/easy-pwa.ts` — a tiny module that registers the service worker on load.

**Patches** your entry file:

```tsx
import "./easy-pwa";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
```

**Patches** `index.html` with the manifest and theme tags:

```html
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="theme-color" content="#1f6f5c" />
<link rel="apple-touch-icon" sizes="180x180" href="/icons/icon-180.png" />
```

## What it generates

Every project gets the same installable foundation:

| File | Purpose |
|---|---|
| `public/manifest.webmanifest` | Name, colors, icons, `start_url`, `scope` |
| `public/sw.js` | Precaches the shell, network-first pages, offline fallback |
| `public/offline.html` | Shown when a page can't be reached |
| `public/icons/icon-192.png` | Standard icon |
| `public/icons/icon-512.png` | Standard icon |
| `public/icons/icon-maskable-512.png` | Android adaptive icon |
| `public/icons/icon-180.png` | Apple touch icon |

Then one small integration file per setup:

| Setup | Generated | Patched |
|---|---|---|
| Next.js App Router | `app/easy-pwa.tsx` | `app/layout.tsx` — import + `<EasyPWA />` |
| Next.js Pages Router | `components/EasyPWA.tsx` | prints the `_app` snippet |
| React (Vite) | `src/easy-pwa.ts` | `src/main.tsx` + `index.html` |

Existing files are never overwritten unless you pass `--force`. Running it twice is safe.

## Options

```
npx easy-pwa-setup init [dir] [options]

  --name <name>              App name shown in the manifest
  --short-name <name>        Short name for the home screen
  --theme-color <hex>        Theme color (default #1f6f5c)
  --background-color <hex>   Splash background (default #f6f5f1)
  --base-path <path>         Serve the app from a sub-path, e.g. /dashboard
  --framework <name>         auto | next-app | next-pages | vite
  -f, --force                Overwrite existing generated files
  --dry-run                  Show what would change without writing
  --no-patch                 Do not edit layout or entry files
  -h, --help                 Show help
  -v, --version              Show the version
```

### Examples

```bash
# current project, defaults from package.json
npx easy-pwa-setup init

# another directory, custom branding
npx easy-pwa-setup init ./apps/web --name "Acme Portal" --theme-color "#0f766e"

# preview changes only
npx easy-pwa-setup init --dry-run

# app served from https://example.com/dashboard
npx easy-pwa-setup init --base-path /dashboard
```

`--base-path` assumes the generated files in `public/` are reachable under that
path — configure Next.js `basePath`, Vite `base`, or your reverse proxy to match.

## How the service worker behaves

- **Pages** — network first; falls back to the cached copy, then `offline.html`.
- **Static assets** — cache first, refreshed in the background so unhashed files do not go stale.
- **APIs (`/api/*`) and framework data (`/_next/data`, RSC payloads, image optimizer)** — never intercepted, so they always hit the network.
- **Other GET requests** — JSON, GraphQL, tRPC, and similar endpoints are left to the browser.
- **Private responses** — anything sent with `Cache-Control: no-store` or `private`, or `Vary: *`, is never stored.
- **Navigation while offline** — your last visited pages and the offline page keep working.

The cache name is `easy-pwa-<version>` (default `easy-pwa-v1`), prefixed with the base path when one is used (`easy-pwa-dashboard-v1`). On activate, the SW clears old `easy-pwa-*` caches for the same scope.

### Update flow (important for Next.js deploys)

The generated SW uses `skipWaiting()` on install and `clients.claim()` on activate, so updates take effect quickly. Because navigations are network-first, normal online deploys usually pick up fresh HTML. However, the cache version is **not automatically tied to your app build** — if a user gets an offline/flaky fallback to an older cached page after a deploy, that page can reference stale `_next/static` chunks.

For deploy-safe behavior:
- Bump the SW cache version when you ship caching changes: `npx easy-pwa-setup init --sw-version v2` (or edit `VERSION` in `public/sw.js`).
- If you want more control, replace `skipWaiting()` with a “New version available — refresh” prompt in your app and reload after the user confirms.

## Installability checklist

- Service workers only run on **HTTPS** or **localhost**.
- Chrome/Edge show an install icon in the address bar when the manifest has a 192px and 512px icon and the page registers a service worker.
- Safari uses **Add to Home Screen**; the 180px Apple icon is included.

## Requirements

- Node.js **18.17+**
- Next.js 13+ or React 17+ with Vite

## Removing it

Delete the generated files and the one import/component the CLI added. Nothing else in your project is modified.

## Programmatic API

```ts
import { init, detectProject } from "easy-pwa-setup";

const result = init({ cwd: process.cwd(), name: "My App" });
console.log(result.actions, result.manualSteps);
```

The package is ESM-only; use `import`, not `require`.

## Development

```bash
npm install
npm run build      # compile the CLI to dist/
npm run typecheck
npm test           # build, then run the Node test suite
npm run icons      # regenerate PNG icons (requires Python + Pillow)
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the project layout, and
[PUBLISHING.md](PUBLISHING.md) for release steps.

## License

MIT
