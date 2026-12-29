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

import { dirname, extname, join, resolve } from "node:path";

export interface PreviewBundle {
  /** Script to run on the page, with every import included. */
  script: string;
  /** CSS that the modules import. */
  styles: string;
}

/**
 * Bundle in-memory modules for a screenshot page.
 *
 * Captures run before Razorwind writes files, so generated modules are passed
 * as text. All other imports resolve from `root`, and local assets are inlined.
 * The project's own Vite, PostCSS, and `.env` files are not loaded.
 *
 * The plugin supplies Vite's `build`, so core does not depend on it.
 */
export async function bundlePreview<TConfig>(options: {
  build: (config: TConfig) => Promise<unknown>;
  /** Project directory that imports resolve from. */
  root: string;
  /** Source text by path relative to `root`. */
  modules: Record<string, string>;
  /** Key in `modules` that renders the scene. */
  entry: string;
  /** Extra Vite plugins, such as an import alias. */
  plugins?: readonly object[];
}): Promise<PreviewBundle> {
  const { build, root, entry, plugins = [] } = options;
  const modules = new Map(
    Object.entries(options.modules).map(([path, code]) => [
      resolve(root, path),
      code
    ])
  );
  const find = (path: string) =>
    ["", ".tsx", ".ts", ".jsx", ".js"]
      .map(extension => `${path}${extension}`)
      .find(candidate => modules.has(candidate));

  const { output } = (await build({
    configFile: false,
    envDir: false,
    publicDir: false,
    root,
    logLevel: "silent",
    css: { postcss: {} },
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    // Without this, a NODE_ENV other than "production" selects React's
    // development-only JSX runtime, which the production bundle lacks.
    oxc: { jsx: { runtime: "automatic", development: false } },
    build: {
      write: false,
      assetsInlineLimit: Number.MAX_SAFE_INTEGER,
      rolldownOptions: {
        input: resolve(root, entry),
        output: { format: "iife" }
      }
    },
    plugins: [
      {
        name: "razorwind-preview",
        enforce: "pre",
        resolveId: (id: string, importer?: string) =>
          find(
            id.startsWith(".") && importer ? join(dirname(importer), id) : id
          ),
        load: (id: string) => modules.get(id)
      },
      ...plugins
    ]
  } as TConfig)) as {
    output: Array<{ fileName: string; code?: string; source?: unknown }>;
  };

  return {
    script: output.map(file => file.code ?? "").join("\n"),
    styles: output
      .filter(file => extname(file.fileName) === ".css")
      .map(file => String(file.source))
      .join("\n")
  };
}
