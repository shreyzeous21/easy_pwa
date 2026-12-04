# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/OWNER/easy-pwa-setup/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/OWNER/easy-pwa-setup/releases/tag/v1.0.0
