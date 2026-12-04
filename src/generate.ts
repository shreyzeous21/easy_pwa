import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectProject } from "./detect.js";
import { importPath, patchEntry, patchHtmlShell, patchNextLayout } from "./patch.js";
import type { PatchOutcome } from "./patch.js";
import {
  offlinePage,
  pwaComponent,
  registrationModule,
  serviceWorker,
} from "./templates.js";
import type { Action, InitOptions, InitResult } from "./types.js";

const assetsDir = fileURLToPath(new URL("../assets/", import.meta.url));

const ICONS = ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon-180.png"];

export function init(options: InitOptions = {}): InitResult {
  const root = path.resolve(options.cwd ?? process.cwd());
  const force = options.force ?? false;
  const dryRun = options.dryRun ?? false;
  const patch = options.patch ?? true;

  const detection = detectProject(root, options.framework);
  const basePath = normalizeBasePath(options.basePath);
  const themeColor = options.themeColor?.trim() || "#1f6f5c";
  const backgroundColor = options.backgroundColor?.trim() || "#f6f5f1";
  const appName = options.name?.trim() || humanize(detection.packageName);
  const shortName = options.shortName?.trim() || shortNameFor(appName);
  const description = detection.description || `${appName} — an installable web app.`;

  const actions: Action[] = [];
  const manualSteps: string[] = [];
  const warnings: string[] = [];

  const relative = (absolute: string): string =>
    toPosix(path.relative(root, absolute)) || ".";

  const report = (kind: Action["kind"], absolute: string, note?: string): void => {
    actions.push({ kind, path: relative(absolute), ...(note ? { note } : {}) });
  };

  const emitText = (absolute: string, content: string): void => {
    const existed = existsSync(absolute);
    if (existed && !force) {
      report("skip", absolute, "already exists (use --force to overwrite)");
      return;
    }
    if (!dryRun) {
      mkdirSync(path.dirname(absolute), { recursive: true });
      writeFileSync(absolute, content);
    }
    report(existed ? "update" : "create", absolute);
  };

  const emitIcon = (name: string, absolute: string): void => {
    const existed = existsSync(absolute);
    if (existed && !force) {
      report("skip", absolute, "already exists (use --force to overwrite)");
      return;
    }
    if (!dryRun) {
      mkdirSync(path.dirname(absolute), { recursive: true });
      copyFileSync(path.join(assetsDir, name), absolute);
    }
    report(existed ? "update" : "create", absolute);
  };

  const applyPatch = (
    absolute: string,
    transform: (content: string) => PatchOutcome,
  ): void => {
    if (!existsSync(absolute)) {
      warnings.push(`Skipped ${relative(absolute)}: file not found.`);
      return;
    }

    const before = readFileSync(absolute, "utf8");
    const outcome = transform(before);

    if (outcome.status === "already") {
      report("skip", absolute, "already configured");
      return;
    }
    if (outcome.status === "manual") {
      report("skip", absolute, outcome.reason);
      warnings.push(`${relative(absolute)}: ${outcome.reason}`);
      return;
    }
    if (outcome.content === before) return;

    if (!dryRun) writeFileSync(absolute, outcome.content);
    report("update", absolute);
  };

  // --- Public assets -------------------------------------------------------
  const manifest = {
    name: appName,
    short_name: shortName,
    description,
    start_url: `${basePath}/`,
    scope: `${basePath}/`,
    display: "standalone",
    background_color: backgroundColor,
    theme_color: themeColor,
    icons: [
      {
        src: `${basePath}/icons/icon-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${basePath}/icons/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${basePath}/icons/icon-maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  emitText(
    path.join(detection.publicDir, "manifest.webmanifest"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  emitText(path.join(detection.publicDir, "sw.js"), serviceWorker(basePath));
  emitText(
    path.join(detection.publicDir, "offline.html"),
    offlinePage(appName, basePath, themeColor),
  );
  for (const icon of ICONS) {
    emitIcon(icon, path.join(detection.publicDir, "icons", icon));
  }

  // --- Framework integration ----------------------------------------------
  switch (detection.framework) {
    case "next-app": {
      const componentDir = detection.layoutFile
        ? path.dirname(detection.layoutFile)
        : detection.componentDir;
      const componentPath = path.join(
        componentDir,
        `easy-pwa.${detection.language === "ts" ? "tsx" : "jsx"}`,
      );
      emitText(componentPath, pwaComponent(basePath, themeColor));

      const layoutFile = detection.layoutFile;
      if (layoutFile && patch) {
        const specifier = moduleSpecifier(layoutFile, componentPath);
        applyPatch(layoutFile, (content) => patchNextLayout(content, specifier));
      } else if (layoutFile) {
        manualSteps.push(
          `Import EasyPWA from "${moduleSpecifier(layoutFile, componentPath)}" and render <EasyPWA /> inside ${relative(layoutFile)}.`,
        );
      } else {
        manualSteps.push(
          `No app/layout found. Create one and render <EasyPWA /> from "${relative(componentPath)}".`,
        );
        warnings.push("Could not find an App Router layout to patch.");
      }
      break;
    }

    case "next-pages": {
      const componentPath = path.join(
        detection.componentDir,
        `EasyPWA.${detection.language === "ts" ? "tsx" : "jsx"}`,
      );
      emitText(componentPath, pwaComponent(basePath, themeColor));

      const appFile =
        detection.pagesAppFile ??
        path.join(root, "pages", `_app.${detection.language === "ts" ? "tsx" : "jsx"}`);
      const specifier = moduleSpecifier(appFile, componentPath);
      manualSteps.push(
        `In ${relative(appFile)}: import EasyPWA from "${specifier}" and render <EasyPWA /> once, above <Component />.`,
      );
      manualSteps.push(
        "If that file does not exist yet, add it in pages/_app and wrap your app component.",
      );
      break;
    }

    case "vite":
    case "cra":
    case "react":
    case "unknown": {
      const modulePath = path.join(
        detection.componentDir,
        `easy-pwa.${detection.language === "ts" ? "ts" : "js"}`,
      );
      emitText(modulePath, registrationModule(basePath));

      const entryFile = detection.entryFile;
      if (entryFile && patch) {
        const specifier = moduleSpecifier(entryFile, modulePath);
        applyPatch(entryFile, (content) => patchEntry(content, specifier));
      } else if (entryFile) {
        manualSteps.push(
          `Import "${moduleSpecifier(entryFile, modulePath)}" at the top of ${relative(entryFile)}.`,
        );
      } else {
        const specifier = `./${path.basename(modulePath).replace(/\.(tsx|jsx|ts|js|mts|cts|mjs|cjs)$/, "")}`;
        manualSteps.push(
          `Import "${specifier}" from your app entry (the file is ${relative(modulePath)}).`,
        );
        warnings.push("Could not find an app entry file to patch.");
      }

      const indexHtml = detection.indexHtml;
      if (indexHtml && patch) {
        applyPatch(indexHtml, (content) => patchHtmlShell(content, { basePath, themeColor }));
      } else if (indexHtml) {
        manualSteps.push(
          `Add <link rel="manifest" href="${basePath}/manifest.webmanifest" /> to ${relative(indexHtml)}.`,
        );
      } else {
        manualSteps.push(
          `Add <link rel="manifest" href="${basePath}/manifest.webmanifest" /> to your HTML shell.`,
        );
      }

      if (detection.framework === "unknown") {
        warnings.push(
          "Could not detect Next.js or React. Generated a standalone registration module — import it from your app entry.",
        );
      }
      break;
    }
  }

  if (basePath) {
    warnings.push(
      `Base path is "${basePath}". Make sure your host serves the public files from that path.`,
    );
  }

  return {
    detection,
    actions,
    manualSteps: dedupe(manualSteps),
    warnings: dedupe(warnings),
    options: { force, dryRun, patch, appName, basePath, themeColor },
  };
}

function normalizeBasePath(value?: string): string {
  if (!value) return "";
  let base = value.trim();
  if (!base || base === "/") return "";
  if (!base.startsWith("/")) base = `/${base}`;
  return base.replace(/\/+$/, "");
}

function humanize(packageName: string): string {
  const unscoped = packageName.replace(/^@[^/]+\//, "");
  const words = unscoped.replace(/[-_.]+/g, " ").trim();
  if (!words) return "My App";
  return words.replace(/\b\w/g, (character) => character.toUpperCase());
}

function shortNameFor(appName: string): string {
  if (appName.length <= 12) return appName;
  const [firstWord] = appName.split(/\s+/);
  return (firstWord ?? appName).slice(0, 12);
}

function moduleSpecifier(fromFile: string, modulePath: string): string {
  return importPath(fromFile, modulePath.replace(/\.(tsx|jsx|ts|js|mts|cts|mjs|cjs)$/, ""));
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

function dedupe(values: string[]): string[] {
  return [...new Set(values)];
}
