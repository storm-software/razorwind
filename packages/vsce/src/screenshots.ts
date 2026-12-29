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

// Callbacks passed to `page.evaluate` run in the browser.
/// <reference lib="dom" />

import type { ScreenshotFile, ScreenshotProvider } from "@razorwind/core";
import { withCleanup } from "@razorwind/core/utils";
import { spawn } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  open,
  realpath,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import type { Readable } from "node:stream";

const SAMPLE = `// Ships docked in each harbor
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

/**
 * Reject the `code` command, which starts VS Code in the background and exits.
 * The app would then run without a connection to this process.
 */
async function checkExecutable(executablePath: string): Promise<string> {
  const path = await realpath(executablePath).catch((error: unknown) => {
    throw new Error(
      `@razorwind/vsce screenshots.executablePath "${executablePath}" was not found.`,
      { cause: error }
    );
  });
  const file = await open(path);
  const { buffer } = await withCleanup(
    async () => file.read({ buffer: new Uint8Array(2) }),
    async () => file.close()
  );
  if (String.fromCodePoint(...buffer) === "#!") {
    throw new Error(
      `@razorwind/vsce screenshots.executablePath "${executablePath}" is a script. Use the program it starts, such as /usr/share/code/code on Linux.`
    );
  }

  return path;
}

/** Start a private X server, so no window appears on the user's desktop. */
async function openDisplay(
  signal: AbortSignal
): Promise<{ name: string; close: () => Promise<void> }> {
  const server = spawn(
    "Xvfb",
    ["-displayfd", "3", "-screen", "0", "1920x1200x24", "-nolisten", "tcp"],
    {
      signal,
      killSignal: "SIGKILL",
      stdio: ["ignore", "ignore", "pipe", "pipe"]
    }
  );
  const exited = new Promise<void>(resolve => {
    server.once("close", () => resolve());
  });
  const close = async () => {
    server.kill("SIGKILL");
    await exited;
  };

  const name = await new Promise<string>((resolve, reject) => {
    let log = "";
    server.stderr!.on("data", chunk => {
      log += String(chunk);
    });
    server.once("error", (error: NodeJS.ErrnoException) => {
      reject(
        error.code === "ENOENT"
          ? new Error(
              'VS Code screenshots on Linux need Xvfb, which was not found. Install it, for example with "sudo apt install xvfb".',
              { cause: error }
            )
          : error
      );
    });
    server.once("close", () => reject(new Error(`Xvfb did not start. ${log}`)));
    (server.stdio[3] as Readable).once("data", chunk =>
      resolve(`:${String(chunk).trim()}`)
    );
  });

  return { name, close };
}

/** Only what a program needs to start. No credentials, profile or desktop. */
function isolatedEnvironment(
  root: string,
  display: string | undefined
): Record<string, string> {
  const { LANG, PATH, SystemRoot } = process.env;

  return Object.fromEntries(
    Object.entries({
      LANG,
      PATH,
      SystemRoot,
      DISPLAY: display,
      HOME: root,
      USERPROFILE: root,
      APPDATA: root,
      LOCALAPPDATA: root,
      TMPDIR: root,
      TEMP: root,
      XDG_CACHE_HOME: join(root, "cache"),
      XDG_CONFIG_HOME: join(root, "config"),
      XDG_DATA_HOME: join(root, "data"),
      XDG_RUNTIME_DIR: root
    }).filter((entry): entry is [string, string] => entry[1] !== undefined)
  );
}

function createProvider(executablePath: string): ScreenshotProvider {
  return {
    scenes: [{ id: "editor", alt: "TypeScript file in the VS Code editor" }],
    open: async startup => {
      const program = await checkExecutable(executablePath);
      const { _electron } = await import("playwright-core").catch(
        (error: unknown) => {
          throw new Error(
            `The built-in renderer needs an optional package. Install it with "npm install -D playwright-core", or set screenshots.capture. ${String(error)}`,
            { cause: error }
          );
        }
      );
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

          const root = await mkdtemp(join(tmpdir(), "razorwind-vsce-"));
          let app: Awaited<ReturnType<typeof _electron.launch>> | undefined;
          let pid: number | undefined;
          const stop = () => {
            if (pid === undefined) {
              return;
            }
            try {
              // Playwright starts the app as a group leader outside Windows.
              process.kill(
                process.platform === "win32" ? pid : -pid,
                "SIGKILL"
              );
            } catch {
              // It has already exited.
            }
          };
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
              await writeFile(join(project, "ships.ts"), SAMPLE);
              await writeFile(
                join(user, "User", "settings.json"),
                JSON.stringify({
                  "chat.disableAIFeatures": true,
                  "editor.cursorBlinking": "solid",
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
                  // Without this, VS Code ignores the private display on Wayland.
                  ...(display ? ["--ozone-platform=x11"] : []),
                  project,
                  join(project, "ships.ts")
                ]
              });
              ({ pid } = app.process());
              signal.throwIfAborted();

              const page = await app.firstWindow();
              await app.evaluate((electron, { height, width }) => {
                const { BrowserWindow: windows } = electron as unknown as {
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

              return page.screenshot({ animations: "disabled" });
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
 * Built-in renderer that opens generated themes in a real VS Code window.
 *
 * Returns the same provider for the same program, so themes that generate
 * separately share one display.
 */
export function vsceScreenshots(executablePath: string): ScreenshotProvider {
  let provider = providers.get(executablePath);
  if (!provider) {
    provider = createProvider(executablePath);
    providers.set(executablePath, provider);
  }

  return provider;
}
