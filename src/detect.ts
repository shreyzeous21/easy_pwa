import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Detection, Framework, Language } from "./types.js";

interface PackageJson {
  name?: string;
  description?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const NEXT_LAYOUT_FILES = ["layout.tsx", "layout.jsx", "layout.js"];
const PAGES_APP_FILES = ["_app.tsx", "_app.jsx", "_app.js"];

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
    const raw = readFileSync(pkgPath, "utf8").replace(/^\uFEFF/, "");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("package.json must contain a JSON object.");
    }
    pkg = parsed as PackageJson;
  } catch (error) {
    const detail = error instanceof Error ? ` ${error.message}` : "";
    throw new Error(`Could not parse ${pkgPath}.${detail} Fix the JSON and try again.`);
  }

  const deps: Record<string, string> = {
    ...asDependencyMap(pkg.dependencies),
    ...asDependencyMap(pkg.devDependencies),
  };

  // Next.js resolves ./app before ./src/app and ./pages before ./src/pages.
  const pagesDir = findFirstDir(root, ["pages", "src/pages"]);
  const appDir = findFirstDir(root, ["app", "src/app"]);
  const layoutFile = appDir ? findFirstFile(appDir, NEXT_LAYOUT_FILES) : undefined;
  const pagesAppFile = pagesDir ? findFirstFile(pagesDir, PAGES_APP_FILES) : undefined;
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

  const preferredFile = layoutFile ?? pagesAppFile ?? entryFile;
  const language = detectLanguage(root, preferredFile);

  let componentDir: string;
  switch (framework) {
    case "next-app":
      componentDir = appDir ?? path.join(root, "app");
      break;
    case "next-pages": {
      const pagesInSrc =
        pagesDir !== undefined &&
        path.relative(root, pagesDir) === path.join("src", "pages");
      componentDir = pagesInSrc
        ? path.join(root, "src", "components")
        : path.join(root, "components");
      break;
    }
    default:
      componentDir = hasSrcDir ? path.join(root, "src") : root;
      break;
  }

  const packageName = typeof pkg.name === "string" ? pkg.name.trim() : "";
  const description = typeof pkg.description === "string" ? pkg.description.trim() : "";

  return {
    root,
    framework,
    language,
    packageName: packageName || "app",
    description: description || undefined,
    publicDir,
    hasSrcDir,
    pagesDir,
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

function asDependencyMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string> = {};
  for (const [name, version] of Object.entries(value)) {
    if (name === "__proto__" || name === "constructor" || name === "prototype") continue;
    if (typeof version === "string") result[name] = version;
  }
  return result;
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
