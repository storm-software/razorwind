/* -------------------------------------------------------------------

                    🗲 Storm Software - Razorwind

 This code was released as part of the Razorwind project. Razorwind
 is maintained by Storm Software under the Apache-2.0 license, and is
 free for commercial and private use. For more information, please visit
 our licensing page at https://stormsoftware.com/licenses/projects/razorwind.

 Website:                  https://stormsoftware.com
 Repository:               https://github.com/storm-software/razorwind
 Documentation:            https://docs.stormsoftware.com/projects/razorwind
 Contact:                  https://stormsoftware.com/contact

 SPDX-License-Identifier:  Apache-2.0

 ------------------------------------------------------------------- */

// Callbacks passed to `evaluate` run in the app.
/// <reference lib="dom" />

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import type { ScreenshotFile, ScreenshotProvider } from "../types/screenshots";
import {
  checkExecutable,
  isolatedEnvironment,
  killApp,
  openDisplay
} from "./installed-app";
import { withCleanup } from "./screenshots";

/** Code to show in an editor. */
export const TYPESCRIPT_SAMPLE = `// Ships docked in each harbor
import { harbors } from "./harbors";

interface Ship {
  name: string;
  docked: boolean;
}

export function countDocked(ships: Ship[]): string {
  const total = ships.filter(ship => ship.docked).length;
  return \`\${total} of \${harbors.length * 12} berths\`;
}
`;

/** Fills the private display at two pixels per CSS pixel. */
const WINDOW = { width: 960, height: 600 };

/** Find the manifest entry for the theme file, and where the file belongs. */
export function findThemeEntry(
  themeFile: ScreenshotFile,
  manifestFile: ScreenshotFile
): { label: string; path: string } {
  const manifest = JSON.parse(manifestFile.content) as {
    contributes?: { themes?: { label: string; path: string }[] };
  };
  const fileName = basename(themeFile.path);
  const entry = manifest.contributes?.themes?.find(
    ({ path }) => basename(path) === fileName
  );
  if (!entry) {
    throw new Error(
      `The generated ${manifestFile.path} does not list the theme file ${fileName}.`
    );
  }
  const path = relative(".", entry.path);
  if (isAbsolute(entry.path) || path.startsWith("..")) {
    throw new Error(
      `The theme path "${entry.path}" in ${manifestFile.path} is outside the extension.`
    );
  }

  return { label: entry.label, path };
}

/** Whether something, such as a sign-in screen, is in front of the editor. */
export function isEditorCovered(): boolean {
  const editor = document.querySelector(".monaco-editor")!;
  const { height, left, top, width } = editor.getBoundingClientRect();

  return !editor.contains(
    document.elementFromPoint(left + width / 2, top + height / 2)
  );
}

/** The parts of a Playwright page that {@link editorScreenshots} uses. */
interface EditorPage {
  evaluate: <T>(work: () => T) => Promise<T>;
  screenshot: (options: { animations: "disabled" }) => Promise<Uint8Array>;
  setDefaultTimeout: (milliseconds: number) => void;
  waitForFunction: <T>(
    work: (options: T) => boolean,
    options: T,
    settings: { polling: number }
  ) => Promise<unknown>;
  waitForSelector: (selector: string) => Promise<unknown>;
}

/** The parts of a Playwright Electron app that {@link editorScreenshots} uses. */
interface EditorApp {
  close: () => Promise<void>;
  evaluate: <T>(
    work: (electron: unknown, options: T) => void,
    options: T
  ) => Promise<void>;
  firstWindow: () => Promise<EditorPage>;
  process: () => { pid?: number };
}

export interface EditorScreenshotOptions {
  /** Short plugin name, such as `vsce`. */
  plugin: string;
  /** Name of the editor in messages and alt text, such as `VS Code`. */
  app: string;
  /** Program that the user set. */
  executablePath: string;
  /** Usual path of the program on Linux, for the error message. */
  example: string;
  /** Extra arguments that this editor needs. */
  args?: readonly string[];
  /** Loads Playwright, so core does not depend on it. */
  load: () => Promise<{
    _electron: {
      launch: (options: {
        args: string[];
        cwd: string;
        env: Record<string, string>;
        executablePath: string;
      }) => Promise<EditorApp>;
    };
  }>;
}

function createProvider(options: EditorScreenshotOptions): ScreenshotProvider {
  const {
    app: appName,
    args = [],
    example,
    executablePath,
    load,
    plugin
  } = options;

  return {
    scenes: [{ id: "editor", alt: `TypeScript file in the ${appName} editor` }],
    open: async startup => {
      const program = await checkExecutable(plugin, executablePath, example);
      const { _electron } = await load().catch((error: unknown) => {
        throw new Error(
          `The built-in renderer needs an optional package. Install it with "npm install -D playwright-core", or set screenshots.capture. ${String(error)}`,
          { cause: error }
        );
      });
      startup.throwIfAborted();
      const display =
        process.platform === "linux" ? await openDisplay(startup) : undefined;

      return {
        close: async () => display?.close(),
        capture: async ({ files, signal }) => {
          const [themeFile, manifestFile] = files;
          const entry = findThemeEntry(themeFile!, manifestFile!);
          const { colors = {} } = JSON.parse(themeFile!.content) as {
            colors?: Record<string, string>;
          };
          const background = colors["editor.background"];

          const root = await mkdtemp(join(tmpdir(), `razorwind-${plugin}-`));
          let app: EditorApp | undefined;
          let pid: number | undefined;
          // Playwright starts the app as a group leader outside Windows.
          const stop = () => killApp(pid);
          const abort = () => {
            stop();
            // Also ends an app that is still starting. The run fails anyway.
            display?.close().catch(() => undefined);
          };
          signal.addEventListener("abort", abort);

          return withCleanup(
            async () => {
              // Installed, not loaded with --extensionDevelopmentPath, because
              // VS Code then ignores the selected theme and picks one itself.
              const extensions = join(root, "extensions");
              const extension = join(extensions, "theme");
              const project = join(root, "harbor");
              const user = join(root, "user");
              await mkdir(dirname(join(extension, entry.path)), {
                recursive: true
              });
              await mkdir(join(user, "User"), { recursive: true });
              await mkdir(project);
              await writeFile(
                join(extension, "package.json"),
                manifestFile!.content
              );
              await writeFile(join(extension, entry.path), themeFile!.content);
              await writeFile(join(project, "ships.ts"), TYPESCRIPT_SAMPLE);
              await writeFile(
                join(user, "User", "settings.json"),
                JSON.stringify({
                  "chat.disableAIFeatures": true,
                  "editor.cursorBlinking": "solid",
                  // Cursor's agent panel leaves a narrow editor.
                  "editor.wordWrap": "on",
                  "extensions.ignoreRecommendations": true,
                  "security.workspace.trust.enabled": false,
                  "telemetry.telemetryLevel": "off",
                  "typescript.validate.enable": false,
                  "update.mode": "none",
                  "window.autoDetectColorScheme": false,
                  "workbench.colorTheme": entry.label,
                  "workbench.secondarySideBar.defaultVisibility": "hidden",
                  "workbench.startupEditor": "none"
                })
              );

              signal.throwIfAborted();
              app = await _electron.launch({
                executablePath: program,
                cwd: project,
                env: isolatedEnvironment(root, display?.name),
                args: [
                  `--user-data-dir=${user}`,
                  `--extensions-dir=${extensions}`,
                  "--disable-crash-reporter",
                  "--disable-gpu",
                  "--force-device-scale-factor=2",
                  "--password-store=basic",
                  "--skip-release-notes",
                  "--skip-welcome",
                  ...args,
                  // Without this, VS Code ignores the private display on Wayland.
                  ...(display ? ["--ozone-platform=x11"] : []),
                  project,
                  join(project, "ships.ts")
                ]
              });
              ({ pid } = app.process());
              signal.throwIfAborted();

              const page = await app.firstWindow();
              // Only `screenshots.timeout` counts. It closes the app, which ends
              // every wait, while Playwright would give up after 30 seconds.
              page.setDefaultTimeout(0);
              await app.evaluate((electron, { height, width }) => {
                const { BrowserWindow: windows } = electron as {
                  BrowserWindow: {
                    getAllWindows: () => {
                      setContentSize: (width: number, height: number) => void;
                    }[];
                  };
                };
                windows.getAllWindows()[0]!.setContentSize(width, height);
              }, WINDOW);
              await page.waitForSelector(
                ".monaco-editor .view-line span[class^=mtk]"
              );
              await page.waitForFunction(
                ({ background, file }) => {
                  const workbench =
                    document.querySelector<HTMLElement>(".monaco-workbench")!;
                  const actual = getComputedStyle(workbench).getPropertyValue(
                    "--vscode-editor-background"
                  );

                  // VS Code adds a class with the path of the active theme file.
                  return background
                    ? actual.toLowerCase() === background.toLowerCase()
                    : workbench.className.includes(file);
                },
                { background, file: entry.path.replaceAll(/[^\w-]/g, "-") },
                { polling: 100 }
              );

              const image = await page.screenshot({ animations: "disabled" });
              if (await page.evaluate(isEditorCovered)) {
                throw new Error(
                  `A screen in front of the ${appName} editor, such as a sign-in screen, hides the theme. Set screenshots.capture to handle it yourself.`
                );
              }

              return image;
            },
            async () => {
              signal.removeEventListener("abort", abort);
              await app?.close().catch(() => undefined);
              stop();
              await rm(root, { recursive: true, force: true, maxRetries: 5 });
            }
          );
        }
      };
    }
  };
}

const providers = new Map<string, ScreenshotProvider>();

/**
 * Built-in renderer that opens generated themes in a real VS Code window, or
 * in an editor based on it.
 *
 * Returns the same provider for the same program, so themes that generate
 * separately share one display.
 */
export function editorScreenshots(
  options: EditorScreenshotOptions
): ScreenshotProvider {
  const key = `${options.plugin}:${options.executablePath}`;
  let provider = providers.get(key);
  if (!provider) {
    provider = createProvider(options);
    providers.set(key, provider);
  }

  return provider;
}
