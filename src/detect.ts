import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Detection, Framework, Language } from "./types.js";

interface PackageJson {
  name?: string;
  description?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const NEXT_LAYOUTS = [
  "app/layout.tsx",
  "app/layout.jsx",
  "app/layout.js",
  "src/app/layout.tsx",
  "src/app/layout.jsx",
  "src/app/layout.js",
];

const PAGES_APP = [
  "pages/_app.tsx",
  "pages/_app.jsx",
  "pages/_app.js",
  "src/pages/_app.tsx",
  "src/pages/_app.jsx",
  "src/pages/_app.js",
];

const ENTRIES = [
  "src/main.tsx",
  "src/main.jsx",
  "src/main.ts",
  "src/main.js",
  "src/index.tsx",
  "src/index.jsx",
  "src/index.ts",
  "src/index.js",
];

export function detectProject(cwd: string, override?: Framework | "auto"): Detection {
  const root = path.resolve(cwd);
  const pkgPath = path.join(root, "package.json");

  if (!isFile(pkgPath)) {
    throw new Error(
      `No package.json found in ${root}.\nRun easy-pwa-setup inside the root of your Next.js or React project.`,
    );
  }

  let pkg: PackageJson;
  try {
    pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as PackageJson;
  } catch {
    throw new Error(`Could not parse ${pkgPath}. Fix the JSON and try again.`);
  }

  const deps: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies };

  const layoutFile = findFirstFile(root, NEXT_LAYOUTS);
  const pagesAppFile = findFirstFile(root, PAGES_APP);
  const pagesDir = findFirstDir(root, ["src/pages", "pages"]);
  const appDir = layoutFile
    ? path.dirname(layoutFile)
    : findFirstDir(root, ["src/app", "app"]);
  const entryFile = findFirstFile(root, ENTRIES);
  const indexHtml = findFirstFile(root, ["index.html", "public/index.html"]);
  const hasSrcDir = isDir(path.join(root, "src"));
  const publicDir = path.join(root, "public");

  let framework: Framework;
  if (override && override !== "auto") {
    framework = override;
  } else if (deps.next) {
    if (layoutFile) framework = "next-app";
    else if (pagesDir) framework = "next-pages";
    else framework = "next-app";
  } else if (deps.vite) {
    framework = "vite";
  } else if (deps["react-scripts"]) {
    framework = "cra";
  } else if (deps.react) {
    framework = "react";
  } else {
    framework = "unknown";
  }

  const preferredFile = layoutFile ?? entryFile;
  const language = detectLanguage(root, preferredFile);

  let componentDir: string;
  switch (framework) {
    case "next-app":
      componentDir = appDir ?? path.join(root, "app");
      break;
    case "next-pages":
      componentDir = pagesDir?.includes(`${path.sep}src${path.sep}`)
        ? path.join(root, "src", "components")
        : path.join(root, "components");
      break;
    default:
      componentDir = hasSrcDir ? path.join(root, "src") : root;
      break;
  }

  return {
    root,
    framework,
    language,
    packageName: pkg.name?.trim() || "app",
    description: pkg.description?.trim() || undefined,
    publicDir,
    hasSrcDir,
    layoutFile,
    pagesAppFile,
    entryFile,
    indexHtml,
    componentDir,
  };
}

function detectLanguage(root: string, preferredFile?: string): Language {
  if (preferredFile) {
    const ext = path.extname(preferredFile);
    if (ext === ".ts" || ext === ".tsx" || ext === ".mts" || ext === ".cts") return "ts";
    if (ext === ".js" || ext === ".jsx" || ext === ".mjs" || ext === ".cjs") return "js";
  }
  return isFile(path.join(root, "tsconfig.json")) ? "ts" : "js";
}

function findFirstFile(root: string, candidates: string[]): string | undefined {
  for (const relative of candidates) {
    const absolute = path.join(root, relative);
    if (isFile(absolute)) return absolute;
  }
  return undefined;
}

function findFirstDir(root: string, candidates: string[]): string | undefined {
  for (const relative of candidates) {
    const absolute = path.join(root, relative);
    if (isDir(absolute)) return absolute;
  }
  return undefined;
}

function isFile(target: string): boolean {
  try {
    return statSync(target).isFile();
  } catch {
    return false;
  }
}

function isDir(target: string): boolean {
  try {
    return statSync(target).isDirectory();
  } catch {
    return false;
  }
}
