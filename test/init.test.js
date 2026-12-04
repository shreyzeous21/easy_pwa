import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { init } from "../dist/index.js";
import { addImport, patchEntry, patchNextLayout } from "../dist/patch.js";

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function project(files) {
  const root = mkdtempSync(path.join(tmpdir(), "easy-pwa-test-"));
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(root, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return root;
}

function read(root, name) {
  return readFileSync(path.join(root, name), "utf8");
}

function readJson(root, name) {
  return JSON.parse(read(root, name));
}

function remove(root) {
  rmSync(root, { recursive: true, force: true });
}

const NEXT_PACKAGE = JSON.stringify({
  name: "acme-store",
  dependencies: { next: "15.0.0", react: "19.0.0" },
});

const NEXT_LAYOUT = `import type { Metadata } from "next";

export const metadata: Metadata = { title: "Acme" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`;

const VITE_MAIN = `import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);
`;

const VITE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Vite App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

test("Next.js App Router: generates assets and renders the component", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    const result = init({ cwd: root });
    assert.equal(result.detection.framework, "next-app");
    assert.equal(result.detection.language, "ts");

    for (const asset of [
      "public/manifest.webmanifest",
      "public/sw.js",
      "public/offline.html",
      "public/icons/icon-192.png",
      "public/icons/icon-512.png",
      "public/icons/icon-maskable-512.png",
      "public/icons/icon-180.png",
      "app/easy-pwa.tsx",
    ]) {
      assert.ok(existsSync(path.join(root, asset)), `missing ${asset}`);
    }

    const png = readFileSync(path.join(root, "public/icons/icon-192.png"));
    assert.ok(png.subarray(0, 8).equals(PNG_SIGNATURE), "icon is not a PNG");

    const manifest = readJson(root, "public/manifest.webmanifest");
    assert.equal(manifest.name, "Acme Store");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.icons.length, 3);
    assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));

    const layout = read(root, "app/layout.tsx");
    assert.match(layout, /import EasyPWA from "\.\/easy-pwa";/);
    assert.match(layout, /<body>\{children\} <EasyPWA \/><\/body>/);

    const component = read(root, "app/easy-pwa.tsx");
    assert.match(component, /^"use client";/);
    assert.match(component, /serviceWorker\.register/);
  } finally {
    remove(root);
  }
});

test("second run is idempotent", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    init({ cwd: root });
    const layoutAfterFirst = read(root, "app/layout.tsx");

    const second = init({ cwd: root });
    assert.ok(second.actions.every((action) => action.kind === "skip"));
    assert.equal(read(root, "app/layout.tsx"), layoutAfterFirst);
  } finally {
    remove(root);
  }
});

test("dry run writes nothing and base path flows into every file", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    const dry = init({ cwd: root, dryRun: true, basePath: "dashboard/" });
    assert.equal(dry.options.basePath, "/dashboard");
    assert.ok(!existsSync(path.join(root, "public")));
    assert.match(read(root, "app/layout.tsx"), /^import type/);

    init({ cwd: root, basePath: "/dashboard/" });

    const manifest = readJson(root, "public/manifest.webmanifest");
    assert.equal(manifest.start_url, "/dashboard/");
    assert.equal(manifest.scope, "/dashboard/");
    assert.ok(manifest.icons[0].src.startsWith("/dashboard/icons/"));

    const worker = read(root, "public/sw.js");
    assert.match(worker, /const BASE = "\/dashboard";/);

    const component = read(root, "app/easy-pwa.tsx");
    assert.match(component, /const BASE_PATH = "\/dashboard";/);
  } finally {
    remove(root);
  }
});

test("Vite: patches the entry and the HTML shell", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "my-vite-app",
      dependencies: { react: "18.3.1" },
      devDependencies: { vite: "5.4.0" },
    }),
    "tsconfig.json": "{}",
    "src/main.tsx": VITE_MAIN,
    "index.html": VITE_HTML,
  });

  try {
    const result = init({ cwd: root });
    assert.equal(result.detection.framework, "vite");

    assert.match(read(root, "src/main.tsx"), /^import "\.\/easy-pwa";/);
    assert.ok(existsSync(path.join(root, "src/easy-pwa.ts")));

    const html = read(root, "index.html");
    assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest" \/>/);
    assert.match(html, /<meta name="theme-color" content="#1f6f5c" \/>/);
  } finally {
    remove(root);
  }
});

test("Create React App (JavaScript): generates JS and patches public/index.html", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "legacy-dashboard",
      dependencies: { react: "18.2.0", "react-scripts": "5.0.1" },
    }),
    "src/index.js": 'import ReactDOM from "react-dom/client";\nimport App from "./App";\n',
    "public/index.html": "<!doctype html>\n<html><head><title>Dashboard</title></head><body><div id=\"root\"></div></body></html>\n",
  });

  try {
    const result = init({ cwd: root });
    assert.equal(result.detection.framework, "cra");
    assert.equal(result.detection.language, "js");
    assert.ok(existsSync(path.join(root, "src/easy-pwa.js")));
    assert.match(read(root, "public/index.html"), /rel="manifest"/);
  } finally {
    remove(root);
  }
});

test("Next.js Pages Router: creates a component and asks for one manual step", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "@team/docs-site",
      dependencies: { next: "13.5.0", react: "18.2.0" },
    }),
    "tsconfig.json": "{}",
    "src/pages/_app.tsx": "export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n",
  });

  try {
    const result = init({ cwd: root });
    assert.equal(result.detection.framework, "next-pages");
    assert.ok(existsSync(path.join(root, "src/components/EasyPWA.tsx")));
    assert.ok(result.manualSteps.some((step) => step.includes("../components/EasyPWA")));
    const component = read(root, "src/components/EasyPWA.tsx");
    assert.match(component, /import Head from "next\/head";/);
    assert.match(component, /<Head>[\s\S]*rel="manifest"[\s\S]*<\/Head>/);
  } finally {
    remove(root);
  }
});

test("--force overwrites generated files", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    init({ cwd: root });
    writeFileSync(path.join(root, "public/sw.js"), "custom worker");

    init({ cwd: root });
    assert.equal(read(root, "public/sw.js"), "custom worker");

    init({ cwd: root, force: true });
    assert.notEqual(read(root, "public/sw.js"), "custom worker");
    assert.match(read(root, "public/sw.js"), /easy-pwa/);
  } finally {
    remove(root);
  }
});

test("unknown frameworks still get assets and a warning", () => {
  const root = project({ "package.json": JSON.stringify({ name: "plain-project" }) });

  try {
    const result = init({ cwd: root });
    assert.equal(result.detection.framework, "unknown");
    assert.ok(result.warnings.some((warning) => warning.includes("Could not detect")));
    assert.ok(existsSync(path.join(root, "easy-pwa.js")));
  } finally {
    remove(root);
  }
});

test("missing package.json is a clear error", () => {
  const root = mkdtempSync(path.join(tmpdir(), "easy-pwa-empty-"));

  try {
    assert.throws(() => init({ cwd: root }), /No package\.json found/);
  } finally {
    remove(root);
  }
});

test("malformed package.json is reported, and non-string fields do not crash", () => {
  for (const value of ["null", "[]", '"hello"']) {
    const root = project({ "package.json": value });
    try {
      assert.throws(() => init({ cwd: root }), /Could not parse .*JSON object/);
    } finally {
      remove(root);
    }
  }

  const root = project({
    "package.json": JSON.stringify({ name: 42, description: false }),
  });
  try {
    const result = init({ cwd: root });
    assert.equal(result.options.appName, "App");
  } finally {
    remove(root);
  }
});

test("both app/layout and src/app/layout: the root app wins, matching Next.js", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
    "src/app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    init({ cwd: root });
    assert.ok(existsSync(path.join(root, "app/easy-pwa.tsx")));
    assert.match(read(root, "app/layout.tsx"), /<EasyPWA \/>/);
    assert.doesNotMatch(read(root, "src/app/layout.tsx"), /<EasyPWA \/>/);
  } finally {
    remove(root);
  }
});

test("Pages Router under src/pages without _app points at the right file", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "docs",
      dependencies: { next: "14.0.0", react: "18.2.0" },
    }),
    "tsconfig.json": "{}",
    "src/pages/index.tsx": "export default function Page() {\n  return null;\n}\n",
  });

  try {
    const result = init({ cwd: root });
    assert.ok(existsSync(path.join(root, "src/components/EasyPWA.tsx")));
    assert.ok(
      result.manualSteps.some((step) =>
        step.includes('In src/pages/_app.tsx: import EasyPWA from "../components/EasyPWA"'),
      ),
      result.manualSteps.join("\n"),
    );
  } finally {
    remove(root);
  }
});

test("Pages Router JS _app with a tsconfig still generates JS", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "docs",
      dependencies: { next: "14.0.0", react: "18.2.0" },
    }),
    "tsconfig.json": "{}",
    "src/pages/_app.jsx":
      "export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n",
  });

  try {
    const result = init({ cwd: root });
    assert.equal(result.detection.language, "js");
    assert.ok(existsSync(path.join(root, "src/components/EasyPWA.jsx")));
    assert.ok(!existsSync(path.join(root, "src/components/EasyPWA.tsx")));
  } finally {
    remove(root);
  }
});

test("--no-patch leaves the layout alone and prints manual steps", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    const result = init({ cwd: root, patch: false });
    assert.equal(read(root, "app/layout.tsx"), NEXT_LAYOUT);
    assert.ok(existsSync(path.join(root, "app/easy-pwa.tsx")));
    assert.ok(result.manualSteps.some((step) => step.includes("Import EasyPWA")));
  } finally {
    remove(root);
  }
});

test("the layout import is inserted after a use client directive", () => {
  const layout = `"use client";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
`;
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": layout,
  });

  try {
    init({ cwd: root });
    const patched = read(root, "app/layout.tsx");
    assert.match(patched, /^"use client";\nimport EasyPWA from "\.\/easy-pwa";\n/);
    assert.match(patched, /\n {8}<EasyPWA \/>\n {6}<\/body>/);
  } finally {
    remove(root);
  }
});

test("inline <head> patches are separated and use the 180px Apple icon", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "inline-vite",
      devDependencies: { vite: "5.4.0", react: "18.3.1" },
    }),
    "src/main.tsx": 'import React from "react";\n',
    "index.html":
      '<!doctype html>\n<html><head><title>Vite</title></head><body><div id="root"></div></body></html>\n',
  });

  try {
    init({ cwd: root });
    const html = read(root, "index.html");
    assert.match(html, /<\/title>\n {2}<!-- easy-pwa -->\n {2}<link rel="manifest"/);
    assert.match(html, /sizes="180x180" href="\/icons\/icon-180\.png"/);
    assert.doesNotMatch(html, /icon-192\.png/);
  } finally {
    remove(root);
  }
});

test("base paths and colors are validated before anything is written", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    assert.throws(
      () => init({ cwd: root, basePath: '/x";globalThis.pwned=true;//' }),
      /Invalid base path/,
    );
    assert.throws(() => init({ cwd: root, themeColor: 'red"><script>' }), /hex color/);
    assert.throws(() => init({ cwd: root, backgroundColor: "blue" }), /hex color/);
    assert.throws(() => init({ cwd: root, basePath: "/a/../b" }), /cannot contain/);
    assert.ok(!existsSync(path.join(root, "public")));
    assert.equal(read(root, "app/layout.tsx"), NEXT_LAYOUT);
  } finally {
    remove(root);
  }
});

test("untrusted names are escaped in HTML but preserved in the manifest", () => {
  const name = '<img src=x onerror="alert(1)">';
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    init({ cwd: root, name });
    const offline = read(root, "public/offline.html");
    assert.ok(!offline.includes("<img src=x"));
    assert.match(offline, /&lt;img src=x/);
    assert.equal(readJson(root, "public/manifest.webmanifest").name, name);
  } finally {
    remove(root);
  }

  const controlRoot = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });
  try {
    const result = init({ cwd: controlRoot, name: "Acme\u001b[31m\u0007 App" });
    assert.equal(result.options.appName, "Acme [31m App");
    assert.ok(!read(controlRoot, "public/manifest.webmanifest").includes("\u001b"));
  } finally {
    remove(controlRoot);
  }
});

test("the service worker skips Next data, redirects, and non-static requests", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    init({ cwd: root });
    const worker = read(root, "public/sw.js");
    assert.match(worker, /const BASE = "";/);
    assert.match(worker, /_next\/data\//);
    assert.match(worker, /response\.redirected/);
    assert.match(worker, /no-store/);
    assert.match(worker, /cache-control/);
    assert.match(worker, /STATIC_DESTINATIONS\.has/);
    assert.match(worker, /if \(!isStaticAsset\(request, url\)\) return;/);
  } finally {
    remove(root);
  }
});

test("--force does not rewrite files that are already up to date", () => {
  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });

  try {
    init({ cwd: root });
    const result = init({ cwd: root, force: true });
    assert.ok(
      result.actions.every((action) => action.kind === "skip"),
      result.actions.filter((action) => action.kind !== "skip").map((a) => `${a.kind}:${a.path}`).join(", "),
    );
  } finally {
    remove(root);
  }
});

test("an existing manifest link does not block the missing head tags", () => {
  const root = project({
    "package.json": JSON.stringify({
      name: "partial-vite",
      devDependencies: { vite: "5.4.0", react: "18.3.1" },
    }),
    "src/main.tsx": 'import React from "react";\n',
    "index.html":
      '<!doctype html>\n<html><head><link rel="manifest" href="/custom.json" /></head><body><div id="root"></div></body></html>\n',
  });

  try {
    init({ cwd: root });
    const html = read(root, "index.html");
    assert.match(html, /href="\/custom\.json"/);
    assert.equal((html.match(/rel="manifest"/g) || []).length, 1);
    assert.match(html, /name="theme-color"/);
    assert.match(html, /apple-touch-icon/);
  } finally {
    remove(root);
  }
});

test("a project inside a directory named src is not mistaken for src/pages", () => {
  const base = mkdtempSync(path.join(tmpdir(), "easy-pwa-src-path-"));
  const root = path.join(base, "src", "my-app");
  mkdirSync(path.join(root, "pages"), { recursive: true });
  writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({ name: "nested", dependencies: { next: "14.0.0", react: "18.2.0" } }),
  );
  writeFileSync(
    path.join(root, "pages/_app.tsx"),
    "export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n",
  );

  try {
    const result = init({ cwd: root });
    assert.ok(existsSync(path.join(root, "components/EasyPWA.tsx")));
    assert.ok(!existsSync(path.join(root, "src/components/EasyPWA.tsx")));
    assert.ok(
      result.manualSteps.some((step) => step.includes('"../components/EasyPWA"')),
    );
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("CLI: version, help, errors, init, and dry run", () => {
  const env = { ...process.env, NO_COLOR: "1" };
  const version = spawnSync(process.execPath, [CLI, "--version"], { encoding: "utf8", env });
  assert.equal(version.status, 0);
  assert.match(version.stdout.trim(), /^\d+\.\d+\.\d+/);

  const help = spawnSync(process.execPath, [CLI, "--help"], { encoding: "utf8", env });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage/);

  const invalid = spawnSync(
    process.execPath,
    [CLI, "--framework", "not-a-framework"],
    { encoding: "utf8", env },
  );
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Unknown framework/);

  const root = project({
    "package.json": NEXT_PACKAGE,
    "tsconfig.json": "{}",
    "app/layout.tsx": NEXT_LAYOUT,
  });
  try {
    const dry = spawnSync(process.execPath, [CLI, "init", "--dry-run"], {
      cwd: root,
      encoding: "utf8",
      env,
    });
    assert.equal(dry.status, 0, dry.stderr);
    assert.ok(!existsSync(path.join(root, "public")));

    const run = spawnSync(process.execPath, [CLI, "init"], {
      cwd: root,
      encoding: "utf8",
      env,
    });
    assert.equal(run.status, 0, run.stderr);
    assert.ok(existsSync(path.join(root, "public/manifest.webmanifest")));
    assert.match(read(root, "app/layout.tsx"), /<EasyPWA \/>/);
  } finally {
    remove(root);
  }
});

test("published bin has a shebang and no runtime dependencies", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  assert.equal(pkg.bin["easy-pwa-setup"], "dist/cli.js");
  assert.equal(pkg.type, "module");
  assert.equal(pkg.dependencies, undefined);
  assert.ok(pkg.files.includes("dist"));
  assert.ok(pkg.files.includes("assets"));
  assert.ok(readFileSync(CLI, "utf8").startsWith("#!/usr/bin/env node\n"));
});

test("addImport keeps a one-line directive first and patchEntry is exact", () => {
  assert.equal(
    addImport('"use client";export default 1;\n', 'import "./x";'),
    '"use client";\nimport "./x";\nexport default 1;\n',
  );

  assert.equal(
    addImport('// license\n\n"use client";\nconst x = 1;\n', 'import "./x";'),
    '// license\n\n"use client";\nimport "./x";\nconst x = 1;\n',
  );

  assert.equal(
    patchEntry('import "./easy-pwa.css";\n', "./easy-pwa").status,
    "patched",
  );
  assert.equal(
    patchEntry('import "./easy-pwa";\n', "./easy-pwa").status,
    "already",
  );

  const tagOnly = patchNextLayout(
    "<html><body><EasyPWA /></body></html>\n",
    "./easy-pwa",
  );
  assert.equal(tagOnly.status, "patched");
  assert.match(tagOnly.content, /^import EasyPWA from "\.\/easy-pwa";/);
  assert.equal((tagOnly.content.match(/<EasyPWA/g) || []).length, 1);
});
