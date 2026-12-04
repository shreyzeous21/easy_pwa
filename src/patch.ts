import path from "node:path";

export type PatchOutcome =
  | { status: "patched"; content: string }
  | { status: "already" }
  | { status: "manual"; reason: string };

/**
 * Adds an import after any `"use client"` / `"use server"` directive.
 * Leading blank lines and comments are skipped, because a directive must stay
 * the first statement (comments may precede it).
 */
export function addImport(content: string, statement: string): string {
  const directive = content.match(
    /^((?:(?:[ \t]*\/\/[^\n]*(?:\r?\n|$))|(?:[ \t]*\/\*[\s\S]*?\*\/[ \t]*(?:\r?\n)?)|(?:[ \t]*\r?\n))*[ \t]*)(["'])use [^"']+\2;?[ \t]*(\r?\n)?/,
  );
  if (directive) {
    const insertAt = directive[0].length;
    const separator = directive[3] ? "" : "\n";
    return content.slice(0, insertAt) + separator + statement + "\n" + content.slice(insertAt);
  }
  return statement + "\n" + content;
}

export function patchNextLayout(content: string, importPath: string): PatchOutcome {
  const hasComponent = content.includes("<EasyPWA");
  const importPattern = new RegExp(
    `from\\s+["']${escapeRegExp(importPath)}["']`,
  );
  const hasImport =
    importPattern.test(content) || /(?:^|\n)\s*import\s+EasyPWA\b/.test(content);
  if (hasComponent && hasImport) return { status: "already" };

  if (!/<\/body[\s>]/i.test(content)) {
    return {
      status: "manual",
      reason: "Could not find a </body> tag to place <EasyPWA /> in this layout.",
    };
  }

  let next = content;
  if (!hasImport) {
    next = addImport(next, `import EasyPWA from ${JSON.stringify(importPath)};`);
  }

  if (!hasComponent) {
    const closingLine = next.match(/^([ \t]*)<\/body(\s*)>/im);
    if (closingLine) {
      next = next.replace(
        closingLine[0],
        `${closingLine[1]}  <EasyPWA />\n${closingLine[0]}`,
      );
    } else {
      next = next.replace(/<\/body(\s*)>/i, (match, _space, offset: number, whole: string) => {
        const before = whole.slice(0, offset);
        const separator = before.length > 0 && !/\s/.test(before.slice(-1)) ? " " : "";
        return `${separator}<EasyPWA />${match}`;
      });
    }
  }

  return { status: "patched", content: next };
}

export function patchEntry(content: string, importPath: string): PatchOutcome {
  const existing = new RegExp(
    `(?:from\\s+|import\\s+)["']${escapeRegExp(importPath)}["']`,
  );
  if (existing.test(content)) {
    return { status: "already" };
  }
  return {
    status: "patched",
    content: addImport(content, `import ${JSON.stringify(importPath)};`),
  };
}

export function patchHtmlShell(
  content: string,
  options: { basePath: string; themeColor: string },
): PatchOutcome {
  const hasManifest = /rel\s*=\s*["']?manifest["']?/i.test(content);
  const hasThemeColor = /name\s*=\s*["']?theme-color["']?/i.test(content);
  const hasAppleIcon = /rel\s*=\s*["']?apple-touch-icon["']?/i.test(content);
  if (hasManifest && hasThemeColor && hasAppleIcon) return { status: "already" };

  const head = content.match(/([ \t]*)<\/head(\s*)>/i);
  if (!head) {
    return {
      status: "manual",
      reason: "Could not find a </head> tag to add the manifest link.",
    };
  }

  const indent = head[1] ?? "";
  const basePath = escapeAttribute(options.basePath);
  const themeColor = escapeAttribute(options.themeColor);
  const tags: string[] = [];
  if (!content.includes("<!-- easy-pwa -->")) tags.push("<!-- easy-pwa -->");
  if (!hasManifest) {
    tags.push(`<link rel="manifest" href="${basePath}/manifest.webmanifest" />`);
  }
  if (!hasThemeColor) {
    tags.push(`<meta name="theme-color" content="${themeColor}" />`);
  }
  if (!hasAppleIcon) {
    tags.push(`<link rel="apple-touch-icon" sizes="180x180" href="${basePath}/icons/icon-180.png" />`);
  }

  const block = tags.map((tag) => `${indent}  ${tag}`).join("\n");
  const headStart = head.index ?? 0;
  const leadingNewline = content.slice(0, headStart).endsWith("\n") ? "" : "\n";

  return {
    status: "patched",
    content: content.replace(head[0], `${leadingNewline}${block}\n${head[0]}`),
  };
}

/** Import specifier (no extension) from one file to another. */
export function importPath(fromFile: string, toModule: string): string {
  let relative = path.relative(path.dirname(fromFile), toModule).split(path.sep).join("/");
  if (!relative.startsWith(".")) relative = `./${relative}`;
  return relative;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
