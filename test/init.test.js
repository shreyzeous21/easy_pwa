import assert from "node:assert/strict";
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
import { init } from "../dist/index.js";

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
    assert.match(layout, /<body>\{children\}<EasyPWA \/><\/body>/);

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
