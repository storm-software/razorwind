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

import { browserScreenshots, failOnPageError } from "@razorwind/core/utils";
import type { Buffer } from "node:buffer";
import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile
} from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, extname, join, relative } from "node:path";
import { promisify } from "node:util";
import type { StorybookTheme } from "./types";

const ORIGIN = "http://localhost";
const STORY = "harbor-ship--docked";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2"
};

/**
 * A Storybook project with two stories and no framework. The builder stub skips
 * the preview, because the theme only affects the manager around it.
 */
const PROJECT: Record<string, string> = {
  "main.mjs": `import { fileURLToPath } from "node:url";
export default {
  stories: ["./harbor.stories.js"],
  core: {
    builder: fileURLToPath(new URL("./builder.mjs", import.meta.url)),
    disableTelemetry: true
  }
};`,
  "builder.mjs": `export const build = async () => undefined;
export const start = async () => undefined;
export const bail = async () => undefined;`,
  "harbor.stories.js": `export default { title: "Harbor/Ship" };
export const Docked = {};
export const Departed = {};`,
  "manager.ts": `import { addons } from "storybook/manager-api";
import * as generated from "./theme";

const themes = (generated as any).default;
const theme = themes?.base ? themes : themes?.[(globalThis as any).razorwindMember];
(globalThis as any).razorwindTheme = theme;
addons.setConfig({
  layout: { showPanel: false },
  // Remote logos do not load offline. Show the title instead of a broken image.
  theme: theme && {
    ...theme,
    brandImage: theme.brandImage?.startsWith("data:") ? theme.brandImage : null
  }
});`
};

/** Stands in for the story, and tells the manager that it has loaded. */
const STORY_PAGE = `<!doctype html><meta charset="utf-8"><style>
p { margin: 16px; padding: 16px; width: max-content; border: 1px solid #d0d7de; border-radius: 8px; background: white; color: #24292f; font: 16px sans-serif; }
</style><p>Three ships are docked.</p><script>
parent.postMessage(JSON.stringify({
  key: "storybook-channel",
  event: { type: "currentStoryWasSet", args: [{ storyId: "${STORY}", viewMode: "story" }], from: "preview" }
}), "*");
</script>`;

/** Build the manager in a temporary project, and return its files by URL path. */
async function buildManager(
  cli: string,
  theme: string,
  signal: AbortSignal
): Promise<Map<string, Buffer>> {
  const root = await mkdtemp(join(tmpdir(), "razorwind-storybook-"));
  try {
    const config = join(root, ".storybook");
    const output = join(root, "output");
    await mkdir(config);
    await Promise.all(
      Object.entries({ ...PROJECT, "theme.ts": theme }).map(
        async ([name, content]) => writeFile(join(config, name), content)
      )
    );

    const { PATH, SystemRoot } = process.env;
    await promisify(execFile)(
      process.execPath,
      [cli, "build", "--config-dir", config, "--output-dir", output],
      {
        cwd: root,
        // Keeps the user's Storybook settings and credentials out of the build.
        env: {
          PATH,
          SystemRoot,
          HOME: root,
          USERPROFILE: root,
          CI: "1",
          STORYBOOK_DISABLE_TELEMETRY: "1"
        },
        signal
      }
    ).catch((error: Error & { stdout?: string; stderr?: string }) => {
      throw new Error(
        `Storybook could not build the generated theme. ${`${error.stderr ?? ""}${error.stdout ?? ""}`.trim() || error.message}`,
        { cause: error }
      );
    });

    const entries = await readdir(output, {
      recursive: true,
      withFileTypes: true
    });

    return new Map(
      await Promise.all(
        entries
          .filter(entry => entry.isFile())
          .map(async entry => {
            const path = join(entry.parentPath, entry.name);

            return [
              `/${relative(output, path).replaceAll("\\", "/")}`,
              await readFile(path)
            ] as const;
          })
      )
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

/** Shows generated themes in Storybook's own manager, in headless Chromium. */
export const storybookScreenshots = browserScreenshots({
  scenes: [
    { id: "manager", alt: "Storybook sidebar and toolbar with a story open" }
  ],
  packages: ["storybook", "playwright-core"],
  viewport: { width: 800, height: 400 },
  load: async () => {
    const manifest = createRequire(import.meta.url).resolve(
      "storybook/package.json"
    );
    const { bin } = JSON.parse(await readFile(manifest, "utf8")) as {
      bin: string | { storybook: string };
    };
    const { chromium } = await import("playwright-core");

    return {
      chromium,
      cli: join(
        dirname(manifest),
        typeof bin === "string" ? bin : bin.storybook
      ),
      // One file holds every theme, so each build serves several captures.
      builds: new Map<string, Promise<Map<string, Buffer>>>()
    };
  },
  render: async (page, { files, theme, signal }, { builds, cli }) => {
    const { content } = files[0]!;
    let build = builds.get(content);
    if (!build) {
      build = buildManager(cli, content, signal);
      builds.set(content, build);
    }
    const manager = await build;

    await page.addInitScript(member => {
      Object.assign(globalThis, { razorwindMember: member });
    }, theme.member);
    await page.route("**/*", async route => {
      const { origin, pathname } = new URL(route.request().url());
      if (origin === ORIGIN && pathname === "/iframe.html") {
        return route.fulfill({ body: STORY_PAGE, contentType: "text/html" });
      }
      const path = pathname === "/" ? "/index.html" : pathname;
      const body = origin === ORIGIN ? manager.get(path) : undefined;

      return body
        ? route.fulfill({ body, contentType: CONTENT_TYPES[extname(path)] })
        : route.abort();
    });

    const problem = await failOnPageError(page, async () => {
      await page.goto(`${ORIGIN}/?path=/story/${STORY}`);
      const applied = await page.evaluate(
        () =>
          (globalThis as unknown as { razorwindTheme?: StorybookTheme })
            .razorwindTheme
      );
      if (!applied) {
        return `The generated file does not export ${theme.member ? `a "${theme.member}" theme` : "a default theme"}.`;
      }
      await page.waitForSelector(
        `[data-item-id="${STORY}"][data-selected="true"]`
      );
      await page.waitForSelector("#preview-loader", { state: "detached" });
      await page.evaluate(async () => document.fonts.ready);

      return page.evaluate(({ appBg, brandTitle }) => {
        const swatch = document.createElement("i");
        swatch.style.backgroundColor = appBg ?? "";
        document.body.append(swatch);
        const wanted = getComputedStyle(swatch).backgroundColor;
        swatch.remove();
        const sidebar = document.querySelector(".sidebar-container")!;
        if (appBg && getComputedStyle(sidebar).backgroundColor !== wanted) {
          return `The sidebar background is not ${appBg}.`;
        }

        return brandTitle &&
          !sidebar.textContent.includes(brandTitle) &&
          !sidebar.querySelector("img")
          ? `The sidebar does not show the title "${brandTitle}".`
          : undefined;
      }, applied);
    });
    if (problem) {
      throw new Error(
        `Theme "${theme.displayName}" did not appear in Storybook. ${problem}`
      );
    }

    return page.screenshot({ animations: "disabled" });
  }
});
