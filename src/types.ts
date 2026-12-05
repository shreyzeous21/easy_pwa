export type Framework = "next-app" | "next-pages" | "vite" | "cra" | "react" | "unknown";

export type Language = "ts" | "js";

export interface Detection {
  /** Absolute project root. */
  root: string;
  framework: Framework;
  language: Language;
  packageName: string;
  description?: string;
  /** Absolute path to the public directory. */
  publicDir: string;
  hasSrcDir: boolean;
  /** Next.js Pages Router directory, when found. */
  pagesDir?: string;
  /** Next.js App Router root layout, when found. */
  layoutFile?: string;
  /** Next.js Pages Router `_app` file, when found. */
  pagesAppFile?: string;
  /** Vite/CRA/React entry module, when found. */
  entryFile?: string;
  /** HTML shell for Vite/CRA/React, when found. */
  indexHtml?: string;
  /** Absolute directory where the integration module is written. */
  componentDir: string;
}

export interface InitOptions {
  /** Directory of the target project. Defaults to `process.cwd()`. */
  cwd?: string;
  /** Full app name used in the manifest. Derived from package.json by default. */
  name?: string;
  /** Short name for the home screen. */
  shortName?: string;
  /** Manifest theme color. */
  themeColor?: string;
  /** Manifest background color. */
  backgroundColor?: string;
  /** Sub-path the app is served from, e.g. `/dashboard`. */
  basePath?: string;
  /** Service worker cache version (bump on deploy-sensitive SW changes). */
  swVersion?: string;
  /** Overwrite files that already exist. */
  force?: boolean;
  /** Report what would happen without touching disk. */
  dryRun?: boolean;
  /** Patch layout/entry files. Defaults to true. */
  patch?: boolean;
  /** Force a framework instead of detecting it. */
  framework?: Framework | "auto";
}

export type ActionKind = "create" | "update" | "skip";

export interface Action {
  kind: ActionKind;
  /** Path relative to the project root. */
  path: string;
  note?: string;
}

export interface InitResult {
  detection: Detection;
  actions: Action[];
  /** Steps the CLI could not automate. */
  manualSteps: string[];
  warnings: string[];
  options: Required<Pick<InitOptions, "force" | "dryRun" | "patch">> & {
    appName: string;
    shortName: string;
    basePath: string;
    themeColor: string;
    backgroundColor: string;
  };
}
