# easy-pwa-setup

[![npm version](https://img.shields.io/npm/v/easy-pwa-setup.svg)](https://www.npmjs.com/package/easy-pwa-setup)
[![license](https://img.shields.io/npm/l/easy-pwa-setup.svg)](LICENSE)
[![node](https://img.shields.io/node/v/easy-pwa-setup.svg)](package.json)
[![CI](https://github.com/OWNER/easy-pwa-setup/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/easy-pwa-setup/actions/workflows/ci.yml)

Add an installable, offline-ready PWA to any **Next.js** or **React** project with one command.

It writes the manifest, icons, service worker and offline page into your project, then wires up registration for your framework — no config files, no runtime dependency, no lock-in. Generated files are plain code you own.

```bash
npx easy-pwa-setup init
```

## Why

Making an app installable means getting a surprising number of details right: PNG icons at the right sizes, a maskable icon, a manifest with the right `start_url` and `scope`, a service worker with sane caching, an offline fallback, and registration that runs at the right time. `easy-pwa-setup` does all of that once, in the shape your framework expects.

## Install

Works with Next.js (App Router and Pages Router), Vite, Create React App, and any React setup with an entry file.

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

## What it generates

| File | Purpose |
|---|---|
| `public/manifest.webmanifest` | Name, colors, icons, `start_url`, `scope` |
| `public/sw.js` | Precaches the shell, network-first pages, offline fallback |
| `public/offline.html` | Shown when a page can't be reached |
| `public/icons/icon-192.png` | Standard icon |
| `public/icons/icon-512.png` | Standard icon |
| `public/icons/icon-maskable-512.png` | Android adaptive icon |
| `public/icons/icon-180.png` | Apple touch icon |

On top of that it adds a small registration file and patches your app:

| Project | Generated | Patched |
|---|---|---|
| Next.js App Router | `app/easy-pwa.tsx` (client component) | imports it and renders `<EasyPWA />` in `app/layout.tsx` |
| Next.js Pages Router | `components/EasyPWA.tsx` | prints the one-line change for `pages/_app` |
| Vite / CRA / React | `src/easy-pwa.ts` (or `.js`) | imports it in your entry and adds manifest tags to `index.html` |

Existing files are never overwritten unless you pass `--force`. Running it twice is safe.

## Options

```
npx easy-pwa-setup init [dir] [options]

  --name <name>              App name shown in the manifest
  --short-name <name>        Short name for the home screen
  --theme-color <hex>        Theme color (default #1f6f5c)
  --background-color <hex>   Splash background (default #f6f5f1)
  --base-path <path>         Serve the app from a sub-path, e.g. /dashboard
  --framework <name>         auto | next-app | next-pages | vite | cra | react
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

## Next.js Pages Router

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

## How the service worker behaves

- **Pages** — network first; falls back to the cached copy, then `offline.html`.
- **Static assets** — cache first, then runtime-cached.
- **APIs (`/api/*`) and framework data** — never intercepted, so they always hit the network.
- **Navigation while offline** — your last visited pages and the offline page keep working.

The cache name is `easy-pwa-v1`. Bump it (or delete the cache in DevTools) after changing the strategy.

## Installability checklist

- Service workers only run on **HTTPS** or **localhost**.
- Chrome/Edge show an install icon in the address bar when the manifest has a 192px and 512px icon and the page registers a service worker.
- Safari uses **Add to Home Screen**; the 180px Apple icon is included.

## Requirements

- Node.js **18.17+**
- Next.js 13+ or React 17+ (any bundler)

## Removing it

Delete the generated files and the one import/component the CLI added. Nothing else in your project is modified.

## Programmatic API

```ts
import { init, detectProject } from "easy-pwa-setup";

const result = init({ cwd: process.cwd(), name: "My App" });
console.log(result.actions, result.manualSteps);
```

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
