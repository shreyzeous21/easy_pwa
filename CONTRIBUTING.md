# Contributing

Thanks for taking the time to improve `easy-pwa-setup`.

## Setup

```bash
git clone https://github.com/shreyzeous21/easy_pwa.git
cd easy_pwa
npm install
```

Requires Node.js 18.17+ (developed on newer versions).

## Project layout

```
src/cli.ts        argument parsing and terminal output
src/detect.ts     detects the framework and project files
src/generate.ts   writes assets, patches files, builds the result
src/patch.ts      safe text patches for layout/entry/HTML files
src/templates.ts  contents of the generated files
src/types.ts      public types
assets/           PNG icons copied into user projects
scripts/          icon generation (Python + Pillow)
test/             Node test suite (runs against dist/)
```

The generated integration code lives in `src/templates.ts` as template
strings. If you change a template, regenerate a fixture with `--force` and
check the output by eye.

## Commands

```bash
npm run build       # compile to dist/
npm run typecheck   # tsc --noEmit
npm test            # build, then run node --test
npm run icons       # regenerate PNG icons (needs Python + Pillow)
```

Tests create temporary projects in the OS temp directory, run `init()` against
them, and clean up. They run against `dist/`, so `npm test` always builds
first. One test also spawns the built CLI to cover argument parsing and exit
codes.

## Adding a framework

1. Add the framework to `Framework` in `src/types.ts`.
2. Detect it (and its entry/layout files) in `src/detect.ts`.
3. Add its generation branch in `src/generate.ts`.
4. Add a test fixture and assertions in `test/init.test.js`.
5. Update the framework table in `README.md`.

## Pull requests

- Keep the package dependency-free at runtime.
- Generated files should stay plain, readable, and editable — no magic.
- Patches must be idempotent: running the CLI twice is safe.
- Run `npm run typecheck && npm test` before opening a PR.
- Run `npm pack --dry-run` if you change `package.json`, `src/templates.ts`, or
  the `files` list.

## Releasing

See [PUBLISHING.md](PUBLISHING.md).
