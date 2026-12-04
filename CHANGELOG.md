# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Pages Router projects under `src/pages` now point at `src/pages/_app` and
  `src/components`, and JS `_app` files keep the project in JavaScript.
- `package.json` values that are not strings (or a non-object root) now produce
  a clear error instead of a `TypeError`.
- Base paths and colors are validated before generation, so untrusted values
  cannot break out of the generated JavaScript or HTML.
- The service worker no longer caches `/_next/data`, the Next.js image
  optimizer, redirects, range requests, or arbitrary JSON/API GETs, and it
  respects `Cache-Control: no-store` / `private` and `Vary: *`.
- Pages Router's generated component now uses `next/head`, so the manifest,
  theme-color, and Apple icon land in `<head>` where browsers read them.
- Imports are inserted after a leading license comment and `"use client"`
  directive instead of before it, keeping the directive first.
- Regenerating with `--force` no longer rewrites files whose content is already
  current.
- The generated Apple touch icon now points at the 180px asset.
- Next.js directory resolution (root `app`/`pages` before `src/...`) is mirrored,
  so the generated component and the patched file always live in the same tree.

[Unreleased]: https://github.com/shreyzeous21/easy_pwa/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/shreyzeous21/easy_pwa/releases/tag/v1.0.0

## [1.0.0] - 2026-12-04

### Added

- `easy-pwa-setup init` CLI that adds a working PWA to an existing project.
- Framework detection for Next.js App Router, Next.js Pages Router, Vite,
  Create React App, and generic React projects.
- Generated `manifest.webmanifest`, service worker, offline fallback page, and
  192/512/maskable/Apple PNG icons.
- Automatic patching of `app/layout.tsx`, Vite/CRA entry files, and
  `index.html` (skippable with `--no-patch`).
- `--name`, `--short-name`, `--theme-color`, `--background-color`,
  `--base-path`, `--force`, `--dry-run`, and `--framework` options.
- Programmatic API: `init()` and `detectProject()`.
- Offline caching strategy: network-first pages, cache-first assets, offline
  fallback, and APIs/RSC requests left untouched.
- Idempotent runs; existing files are preserved unless `--force` is passed.
- Node test suite and zero runtime dependencies.
