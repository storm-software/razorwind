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
import { createRequire } from "node:module";
import { join } from "node:path";
import type { SandpackTheme } from "./types";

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

/** Mount only the editor, so Sandpack never starts its remote bundler. */
const renderEntry = (theme: string) => `
import { createRoot } from "react-dom/client";
import { SandpackCodeEditor, SandpackProvider } from "@codesandbox/sandpack-react";

createRoot(document.getElementById("root")).render(
  <SandpackProvider
    theme={${theme}}
    customSetup={{ entry: "/ships.ts" }}
    files={{ "/ships.ts": { code: ${JSON.stringify(SAMPLE)}, active: true } }}
    options={{ autorun: false, initMode: "immediate" }}
  >
    <SandpackCodeEditor initMode="immediate" showLineNumbers showRunButton={false} showTabs />
  </SandpackProvider>
);`;

function createProvider(root: string): ScreenshotProvider {
  return browserScreenshots({
    scenes: [{ id: "editor", alt: "TypeScript in the Sandpack code editor" }],
    packages: [
      "@codesandbox/sandpack-react",
      "playwright-core",
      "vite",
      "react",
      "react-dom"
    ],
    viewport: { width: 640, height: 400 },
    load: async () => {
      const { resolve } = createRequire(join(root, "package.json"));
      resolve("@codesandbox/sandpack-react");
      resolve("react-dom/client");
      const [{ chromium }, { build }] = await Promise.all([
        import("playwright-core"),
        import("vite")
      ]);

      return { build, chromium };
    },
    render: async (page, { files, theme }, { build }) => {
      const { content } = files[0]!;
      const { colors, syntax } = JSON.parse(content) as SandpackTheme;
      const { script, styles } = await bundlePreview({
        build,
        root,
        modules: { "razorwind-preview.tsx": renderEntry(content) },
        entry: "razorwind-preview.tsx"
      });

      await page.setContent(
        `<!doctype html><meta charset="utf-8"><style>body { margin: 0; }\n${styles}</style><div id="root"></div>`
      );
      await failOnPageError(page, async () => {
        await page.addScriptTag({ content: script });
        // Tokens get their own elements once the editor has parsed the sample.
        await page.waitForSelector(".cm-line span");
        await page.evaluate(async () => document.fonts.ready);
      });

      const style = (value: string | { color?: string } | undefined) =>
        typeof value === "string" ? value : value?.color;
      const missing = await page.evaluate(
        ({ surface, tokens }) => {
          const swatch = document.createElement("i");
          document.body.append(swatch);
          const normalize = (color: string) => {
            swatch.style.color = "";
            swatch.style.color = color;
            return getComputedStyle(swatch).color;
          };
          const editor = document.querySelector(".cm-editor")!;
          let background = "";
          for (
            let element: Element | null = editor;
            element && !background;
            element = element.parentElement
          ) {
            const color = getComputedStyle(element).backgroundColor;
            background = color === "rgba(0, 0, 0, 0)" ? "" : color;
          }
          const used = new Set(
            [...editor.querySelectorAll(".cm-line span")].map(
              element => getComputedStyle(element).color
            )
          );
          const problems = [
            surface && background !== normalize(surface) ? "surface1" : "",
            tokens.length > 0 &&
            !tokens.some(color => used.has(normalize(color)))
              ? "syntax"
              : ""
          ].filter(Boolean);
          swatch.remove();

          return problems;
        },
        {
          surface: colors?.surface1,
          tokens: [syntax?.keyword, syntax?.string, syntax?.comment]
            .map(style)
            .filter(color => color !== undefined)
        }
      );
      if (missing.length > 0) {
        throw new Error(
          `Theme "${theme.displayName}" did not apply its ${missing.join(" and ")} colors to the Sandpack editor.`
        );
      }

      return page.locator("#root").screenshot({ animations: "disabled" });
    }
  });
}

const providers = new Map<string, ScreenshotProvider>();

/**
 * Built-in renderer that shows a generated theme in Sandpack's code editor.
 *
 * Returns the same provider for the same directory, so themes that generate
 * separately share one browser.
 *
 * @param root - Project directory whose installed packages render the editor.
 */
export function sandpackScreenshots(root: string): ScreenshotProvider {
  let provider = providers.get(root);
  if (!provider) {
    provider = createProvider(root);
    providers.set(root, provider);
  }

  return provider;
}
