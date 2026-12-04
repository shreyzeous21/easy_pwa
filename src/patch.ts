import path from "node:path";

export type PatchOutcome =
  | { status: "patched"; content: string }
  | { status: "already" }
  | { status: "manual"; reason: string };

/** Adds an import after any `"use client"` / `"use server"` directive. */
export function addImport(content: string, statement: string): string {
  const directive = content.match(/^([ \t]*)(["'])use [^"']+\2;?[ \t]*\r?\n/);
  if (directive) {
    const insertAt = directive[0].length;
    return content.slice(0, insertAt) + statement + "\n" + content.slice(insertAt);
  }
  return statement + "\n" + content;
}

export function patchNextLayout(content: string, importPath: string): PatchOutcome {
  if (content.includes("<EasyPWA")) return { status: "already" };

  if (!/<\/body[\s>]/.test(content)) {
    return {
      status: "manual",
      reason: "Could not find a </body> tag to place <EasyPWA /> in this layout.",
    };
  }

  let next = content;
  if (!new RegExp(`from\\s+["']${escapeRegExp(importPath)}["']`).test(next)) {
    next = addImport(next, `import EasyPWA from "${importPath}";`);
  }

  const closingLine = next.match(/^([ \t]*)<\/body(\s*)>/m);
  if (closingLine) {
    next = next.replace(
      closingLine[0],
      `${closingLine[1]}  <EasyPWA />\n${closingLine[0]}`,
    );
  } else {
    next = next.replace(/<\/body(\s*)>/, (match) => `<EasyPWA />${match}`);
  }

  return { status: "patched", content: next };
}

export function patchEntry(content: string, importPath: string): PatchOutcome {
  if (content.includes(importPath) || content.includes("easy-pwa")) {
    return { status: "already" };
  }
  return { status: "patched", content: addImport(content, `import "${importPath}";`) };
}

export function patchHtmlShell(
  content: string,
  options: { basePath: string; themeColor: string },
): PatchOutcome {
  if (/rel=["']manifest["']/.test(content)) return { status: "already" };

  const head = content.match(/([ \t]*)<\/head(\s*)>/i);
  if (!head) {
    return {
      status: "manual",
      reason: "Could not find a </head> tag to add the manifest link.",
    };
  }

  const indent = head[1] ?? "";
  const tags = [
    "<!-- easy-pwa -->",
    `<link rel="manifest" href="${options.basePath}/manifest.webmanifest" />`,
    `<meta name="theme-color" content="${options.themeColor}" />`,
    `<link rel="apple-touch-icon" href="${options.basePath}/icons/icon-192.png" />`,
  ]
    .map((tag) => `${indent}  ${tag}`)
    .join("\n");

  return {
    status: "patched",
    content: content.replace(head[0], `${tags}\n${head[0]}`),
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
