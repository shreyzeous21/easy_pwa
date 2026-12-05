#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { init } from "./index.js";
import type { Framework, InitOptions } from "./types.js";

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

const isTty = Boolean(process.stdout.isTTY) && process.env.NO_COLOR === undefined;
const paint = (code: string, text: string): string => (isTty ? `\x1b[${code}m${text}\x1b[0m` : text);
const bold = (text: string): string => paint("1", text);
const dim = (text: string): string => paint("2", text);
const green = (text: string): string => paint("32", text);
const cyan = (text: string): string => paint("36", text);
const yellow = (text: string): string => paint("33", text);
const red = (text: string): string => paint("31", text);

const FRAMEWORK_LABELS: Record<string, string> = {
  "next-app": "Next.js (App Router)",
  "next-pages": "Next.js (Pages Router)",
  vite: "Vite + React",
  cra: "Create React App",
  react: "React",
  unknown: "Unknown project",
};

const FRAMEWORKS = ["auto", "next-app", "next-pages", "vite", "cra", "react", "unknown"];

const HELP = `
${bold("easy-pwa-setup")} ${dim(`v${pkg.version}`)} — add an installable PWA to Next.js or React

${bold("Usage")}
  npx easy-pwa-setup init [dir] [options]

${bold("Options")}
  --name <name>              App name shown in the manifest
  --short-name <name>        Short name for the home screen
  --theme-color <hex>        Theme color (default #1f6f5c)
  --background-color <hex>   Splash background (default #f6f5f1)
  --base-path <path>         Serve the app from a sub-path, e.g. /dashboard
  --sw-version <version>     Service worker cache version (default v1)
  --framework <name>         ${FRAMEWORKS.join(" | ")}
  -f, --force                Overwrite existing generated files
  --dry-run                  Show what would change without writing
  --no-patch                 Do not edit layout or entry files
  -y, --yes                  Accepted for compatibility (no prompts)
  -h, --help                 Show this help
  -v, --version              Show the version

${bold("Examples")}
  npx easy-pwa-setup init
  npx easy-pwa-setup init ./my-app --name "My App"
  npx easy-pwa-setup init --theme-color "#0f766e" --background-color "#ffffff"
  npx easy-pwa-setup init --base-path /dashboard
`;

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
      yes: { type: "boolean", short: "y", default: false },
      force: { type: "boolean", short: "f", default: false },
      "dry-run": { type: "boolean", default: false },
      "no-patch": { type: "boolean", default: false },
      name: { type: "string" },
      "short-name": { type: "string" },
      "theme-color": { type: "string" },
      "background-color": { type: "string" },
      "base-path": { type: "string" },
      "sw-version": { type: "string" },
      framework: { type: "string" },
    },
  });

  if (values.version) {
    console.log(pkg.version);
    return;
  }
  if (values.help) {
    console.log(HELP.trimStart());
    return;
  }

  const [first, second] = positionals;
  if (first === "help" || first === "--help") {
    console.log(HELP.trimStart());
    return;
  }

  const dir = first === "init" ? (second ?? ".") : (first ?? ".");

  const framework = (values.framework ?? "auto") as Framework | "auto";
  if (!FRAMEWORKS.includes(framework)) {
    throw new Error(
      `Unknown framework "${framework}". Use one of: ${FRAMEWORKS.join(", ")}.`,
    );
  }

  const options: InitOptions = {
    cwd: path.resolve(dir),
    name: values.name,
    shortName: values["short-name"],
    themeColor: values["theme-color"],
    backgroundColor: values["background-color"],
    basePath: values["base-path"],
    swVersion: values["sw-version"],
    force: values.force,
    dryRun: values["dry-run"],
    patch: !values["no-patch"],
    framework,
  };

  const result = init(options);
  printResult(result, options.dryRun === true);
}

function printResult(
  result: ReturnType<typeof init>,
  dryRun: boolean,
): void {
  const { detection, actions, manualSteps, warnings } = result;

  console.log("");
  console.log(`  ${bold("easy-pwa-setup")} ${dim(`v${pkg.version}`)}`);
  console.log(
    `  ${FRAMEWORK_LABELS[detection.framework] ?? detection.framework} ${dim("·")} ${
      detection.language === "ts" ? "TypeScript" : "JavaScript"
    } ${dim("·")} ${result.options.appName}`,
  );
  console.log("");

  for (const action of actions) {
    const label =
      action.kind === "create" ? green("create") : action.kind === "update" ? cyan("update") : dim("skip  ");
    const note = action.note ? dim(`  ${action.note}`) : "";
    console.log(`  ${label}  ${action.path}${note}`);
  }

  const created = actions.filter((action) => action.kind === "create").length;
  const updated = actions.filter((action) => action.kind === "update").length;
  const skipped = actions.filter((action) => action.kind === "skip").length;
  console.log("");
  console.log(
    `  ${created} created, ${updated} updated, ${skipped} skipped${
      dryRun ? dim(" (dry run — nothing written)") : ""
    }`,
  );

  if (manualSteps.length > 0) {
    console.log("");
    console.log(`  ${bold("Manual steps")}`);
    for (const step of manualSteps) console.log(`  ${yellow("•")} ${step}`);
  }

  if (warnings.length > 0) {
    console.log("");
    console.log(`  ${bold("Warnings")}`);
    for (const warning of warnings) console.log(`  ${yellow("!")} ${warning}`);
  }

  console.log("");
  if (dryRun) {
    console.log(`  Re-run without ${bold("--dry-run")} to apply these changes.`);
  } else {
    console.log(`  ${green("Done.")} Start your dev server and open`);
    console.log(`  DevTools → Application → Manifest to check the install prompt.`);
  }
  console.log(
    `  ${dim("Note: service workers only run on https:// or localhost.")}`,
  );
  console.log("");
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error("");
  console.error(`  ${red("error")} ${message}`);
  console.error("");
  process.exitCode = 1;
}
