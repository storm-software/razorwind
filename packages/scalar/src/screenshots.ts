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

// The callback passed to `page.evaluate` runs in the browser.
/// <reference lib="dom" />

import { browserScreenshots } from "@razorwind/core/utils";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// Scalar reads localStorage, which needs a real origin. Requests to this one
// are answered below and never reach the network.
const PAGE_URL = "http://preview.invalid/";

const API = {
  openapi: "3.1.0",
  info: {
    title: "Harbor API",
    version: "1.0.0",
    description: "Track the ships in a harbor. See the **ships** endpoints."
  },
  servers: [{ url: "https://api.example.com" }],
  tags: [{ name: "Ships", description: "Arrivals and departures." }],
  paths: {
    "/ships": {
      get: {
        tags: ["Ships"],
        summary: "List ships",
        parameters: [
          { name: "limit", in: "query", schema: { type: "integer" } }
        ],
        responses: {
          200: {
            description: "Ships in the harbor",
            content: {
              "application/json": {
                example: [{ name: "Ada", berth: 3, docked: true }]
              }
            }
          }
        }
      },
      post: {
        tags: ["Ships"],
        summary: "Register a ship",
        responses: { 201: { description: "Registered" } }
      }
    }
  }
};

/** Read the `--scalar-*` values that apply in one color mode. */
function modeVariables(css: string, mode: string): Array<[string, string]> {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(
      ([, selector]) =>
        selector!.includes(":root") || selector!.includes(`.${mode}-mode`)
    )
    .flatMap(([, , body]) => [...body!.matchAll(/(--scalar-[\w-]+):([^;]+);/g)])
    .map(([, name, value]) => [name!, value!.trim()]);
}

/** Loads the generated stylesheet into an API reference, without network. */
export const scalarScreenshots = browserScreenshots({
  scenes: [
    { id: "reference", alt: "API reference" },
    { id: "light", alt: "API reference in light mode" },
    { id: "dark", alt: "API reference in dark mode" }
  ],
  packages: ["@scalar/api-reference", "playwright-core"],
  viewport: { width: 1200, height: 800 },
  load: async () => {
    const entry = createRequire(import.meta.url).resolve(
      "@scalar/api-reference"
    );
    const { chromium } = await import("playwright-core");

    return { chromium, script: join(dirname(entry), "browser/standalone.js") };
  },
  render: async (page, { example, files, theme }, { script }) => {
    const css = files[0]!.content;
    const mode =
      example.id === "reference"
        ? css.includes(".dark-mode") && !css.includes(".light-mode")
          ? "dark"
          : "light"
        : example.id;

    await page.route(PAGE_URL, async route =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta charset="utf-8"><div id="app"></div>`
      })
    );
    await page.goto(PAGE_URL);
    await page.addScriptTag({ path: script });
    await page.evaluate(
      configuration => {
        const { Scalar } = globalThis as unknown as {
          Scalar: {
            createApiReference: (selector: string, options: object) => void;
          };
        };
        Scalar.createApiReference("#app", configuration);
      },
      {
        content: API,
        customCss: css,
        forceDarkModeState: mode,
        hideDarkModeToggle: true,
        showDeveloperTools: "never",
        telemetry: false,
        withDefaultFonts: false
      }
    );
    await page.waitForSelector("h1");
    await page.waitForLoadState("networkidle");

    const active = await page.evaluate(
      async variables => {
        await document.fonts.ready;
        const style = getComputedStyle(document.body);

        return variables.some(
          ([name, value]) => style.getPropertyValue(name).trim() === value
        );
      },
      modeVariables(css, mode)
    );
    if (!active) {
      throw new Error(
        `Theme "${theme.displayName}" sets no Scalar variables in ${mode} mode.`
      );
    }

    return page.screenshot({ animations: "disabled" });
  }
});
