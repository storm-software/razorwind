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

import { join } from "node:path";
import type { Page } from "playwright-core";
import { chromium } from "playwright-core";
import type { Rolldown } from "vite";
import { build } from "vite";

/**
 * Bundle generated files with a React preview and capture it offline.
 *
 * The files are served from memory, because a capture runs before Razorwind
 * writes them. `entry` must render into `#root`.
 */
export async function renderReact(options: {
  /** Package directory whose dependencies the preview uses. */
  root: string;
  /** Source text by file name. `entry.tsx` is the entry point. */
  modules: Record<string, string>;
  head?: string;
  scripts?: string[];
  /** Fail here when the generated styles are not active. */
  verify: (page: Page) => Promise<unknown>;
}): Promise<Uint8Array> {
  const modules = new Map(
    Object.entries(options.modules).map(([name, code]) => [
      join(options.root, name),
      code
    ])
  );
  const { output } = (await build({
    configFile: false,
    root: options.root,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    // Vitest sets NODE_ENV to "test", which would call React's development-only JSX runtime.
    oxc: { jsx: { runtime: "automatic", development: false } },
    build: {
      write: false,
      rolldownOptions: {
        input: join(options.root, "entry.tsx"),
        output: { format: "iife" }
      }
    },
    plugins: [
      {
        name: "generated-files",
        enforce: "pre",
        resolveId: id => {
          const path = join(options.root, id);
          return modules.has(id) ? id : modules.has(path) ? path : undefined;
        },
        load: id => modules.get(id)
      }
    ]
  })) as Rolldown.RolldownOutput;

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      deviceScaleFactor: 2,
      viewport: { width: 480, height: 240 }
    });
    await page.context().setOffline(true);
    await page.setContent(
      `<!doctype html><meta charset="utf-8">${options.head ?? ""}<style>body { margin: 0 }</style><div id="root"></div>`
    );
    for (const path of options.scripts ?? []) {
      await page.addScriptTag({ path });
    }
    await page.addScriptTag({ content: output[0].code });
    await options.verify(page);

    return await page.screenshot({ animations: "disabled" });
  } finally {
    await browser.close();
  }
}
