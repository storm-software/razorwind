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

import type { ScreenshotProvider } from "@razorwind/core";
import {
  browserScreenshots,
  bundlePreview,
  failOnPageError
} from "@razorwind/core/utils";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { ShadcnScreenshotOptions } from "./types";

interface PreviewRegistry {
  items: Array<{
    name: string;
    files?: Array<{ path: string; content?: string }>;
  }>;
}

const PLUGIN = "@razorwind/shadcn";

function componentName(options: ShadcnScreenshotOptions): string {
  return options.component ?? "button";
}

/** Scene id for a component, such as `button` for `@acme/button`. */
function sceneId(component: string): string {
  return component.replace(/^.*\//, "");
}

/** Read a source file, and refuse one outside the project. */
function readProjectFile(root: string, path: string): string {
  let file: string;
  try {
    file = realpathSync(resolve(root, path));
  } catch {
    throw new Error(
      `${PLUGIN} cannot read the component source "${path}" for its screenshot. Check the component's files.`
    );
  }
  const inside = relative(realpathSync(root), file);
  if (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
    throw new Error(
      `${PLUGIN} does not render "${path}" because it is outside the project directory. Set screenshots.capture to render it yourself.`
    );
  }

  return readFileSync(file, "utf8");
}

/**
 * Collect the source files of one registry component.
 *
 * @returns Source text by path, and the path of the file to render.
 */
export function readComponentSource(
  registry: PreviewRegistry,
  component: string,
  root: string
): { modules: Record<string, string>; main: string } {
  const item = registry.items.find(entry => entry.name === component);
  if (!item) {
    throw new Error(
      `${PLUGIN} has no component "${component}" to capture. Set screenshots.component to one of ${registry.items.map(entry => `"${entry.name}"`).join(", ")}.`
    );
  }
  const sources = (item.files ?? []).filter(({ path }) =>
    /\.[jt]sx?$/.test(path)
  );
  const main =
    sources.find(
      ({ path }) =>
        basename(path).replace(/\.[jt]sx?$/, "") === sceneId(component)
    ) ??
    sources.find(({ path }) => /\.[jt]sx$/.test(path)) ??
    sources[0];
  if (!main) {
    throw new Error(
      `${PLUGIN} component "${component}" has no source file to capture. Choose another with screenshots.component, or set screenshots.capture.`
    );
  }

  return {
    main: main.path,
    modules: Object.fromEntries(
      sources.map(({ path, content }) => [
        path,
        content ?? readProjectFile(root, path)
      ])
    )
  };
}

/** Report missing CSS or source while generating, before a browser starts. */
export function checkPreview(
  registry: PreviewRegistry,
  options: ShadcnScreenshotOptions,
  root: string
): void {
  if (!options.css?.trim()) {
    throw new Error(
      `${PLUGIN} needs your theme's CSS for the built-in screenshot. Set screenshots.css to its text, or set screenshots.capture.`
    );
  }
  readComponentSource(registry, componentName(options), root);
}

function renderEntry(path: string, component: string): string {
  const exportName = sceneId(component)
    .split(/[-_]/)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

  return `
import { createRoot } from "react-dom/client";
import * as source from ${JSON.stringify(path)};

const Component =
  source[${JSON.stringify(exportName)}] ??
  source.default ??
  Object.entries(source).find(([name]) => /^[A-Z]/.test(name))?.[1];
if (!Component) {
  throw new Error(${JSON.stringify(`"${component}" does not export a component.`)});
}
createRoot(document.getElementById("root")).render(<Component>Dock a ship</Component>);`;
}

/**
 * Built-in renderer for one registry component.
 *
 * @param root - Project directory whose installed packages render the component.
 */
export function shadcnScreenshots(
  root: string,
  options: ShadcnScreenshotOptions
): ScreenshotProvider {
  const component = componentName(options);
  const css = options.css ?? "";

  return browserScreenshots({
    scenes: [{ id: sceneId(component), alt: `The ${component} component` }],
    packages: [
      "@tailwindcss/browser",
      "playwright-core",
      "vite",
      "react",
      "react-dom"
    ],
    viewport: { width: 480, height: 84 },
    load: async () => {
      createRequire(join(root, "package.json")).resolve("react-dom/client");
      const tailwind = createRequire(import.meta.url).resolve(
        "@tailwindcss/browser"
      );
      const [{ chromium }, { build }] = await Promise.all([
        import("playwright-core"),
        import("vite")
      ]);

      return { build, chromium, tailwind };
    },
    render: async (page, { files }, { build, tailwind }) => {
      const { main, modules } = readComponentSource(
        JSON.parse(files[0]!.content) as PreviewRegistry,
        component,
        root
      );
      const { script, styles } = await bundlePreview({
        build,
        root,
        modules: {
          ...modules,
          "razorwind-preview.tsx": renderEntry(resolve(root, main), component)
        },
        entry: "razorwind-preview.tsx",
        plugins: [
          {
            name: "shadcn-alias",
            enforce: "pre",
            // The default shadcn alias points at `src/`, or at the project root.
            async resolveId(
              this: { resolve: (id: string) => Promise<unknown> },
              id: string
            ) {
              if (!id.startsWith("@/")) {
                return undefined;
              }
              const path = id.slice(2);
              const found =
                (await this.resolve(join(root, "src", path))) ??
                (await this.resolve(join(root, path)));
              if (!found) {
                throw new Error(
                  `"${id}" was not found in "src" or the project directory. Set screenshots.capture to use another alias.`
                );
              }
              return found;
            }
          }
        ]
      });

      await page.setContent(
        `<!doctype html><meta charset="utf-8"><div id="root" style="padding: 24px"></div>`
      );
      await page.evaluate(
        ([source, imported]) => {
          const add = (text: string, type: string) => {
            const style = document.createElement("style");
            style.type = type;
            style.textContent = text;
            document.head.append(style);
          };
          add(source!, "text/tailwindcss");
          add(imported!, "text/css");
        },
        [
          /@import\s+["']tailwindcss["']/.test(css)
            ? css
            : `@import "tailwindcss";\n${css}`,
          styles
        ]
      );

      const missing = await failOnPageError(page, async () => {
        await page.addScriptTag({ content: script });
        await page.waitForSelector("#root > *", { state: "attached" });
        // Load Tailwind last, so its first build sees the component's classes.
        await page.addScriptTag({ path: tailwind });
        await page.waitForFunction(
          () => document.querySelector("head > style:not([type])")?.textContent
        );

        return page.evaluate(async () => {
          await document.fonts.ready;
          const generated = document.querySelector(
            "head > style:not([type])"
          )!.textContent;

          return [...document.querySelectorAll("#root *")].flatMap(element =>
            [...element.classList].filter(name => {
              if (!/^(?:bg|text|border|ring|fill|stroke)-[a-z]/.test(name)) {
                return false;
              }
              const start = generated.indexOf(`.${CSS.escape(name)} {`);
              if (start === -1) {
                return true;
              }
              // The class exists, but its color variable has no value.
              const rule = generated.slice(
                start,
                generated.indexOf("}", start)
              );

              return (
                name !== "bg-transparent" &&
                rule.includes("background-color: var(") &&
                getComputedStyle(element).backgroundColor === "rgba(0, 0, 0, 0)"
              );
            })
          );
        });
      });
      if (missing.length > 0) {
        throw new Error(
          `screenshots.css does not define the colors for ${[...new Set(missing)].map(name => `"${name}"`).join(", ")}, which "${component}" uses. Pass the CSS that has your theme's colors.`
        );
      }

      return page.screenshot({ animations: "disabled", fullPage: true });
    }
  });
}
