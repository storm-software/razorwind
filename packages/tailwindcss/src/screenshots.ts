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
import { browserScreenshots } from "@razorwind/core/utils";
import { createRequire } from "node:module";

/** Color names to prefer for the card, in order. */
const PREFERRED_COLORS = ["primary", "brand", "accent"];

export interface CardColor {
  /** Name in Tailwind utilities, such as `primary` in `bg-primary`. */
  name: string;
  /** Value declared in the `@theme` block. */
  value: string;
}

/**
 * Choose the theme color the sample card shows.
 *
 * @param css - Generated Tailwind CSS.
 * @param color - Color name to use instead, such as `brand` or `color.brand`.
 */
export function pickCardColor(css: string, color?: string): CardColor {
  const theme = /@theme[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  const colors = [...theme.matchAll(/--color-([\w-]+)\s*:([^;]+);/g)].map(
    ([, name, value]) => ({ name: name!, value: value!.trim() })
  );

  if (color !== undefined) {
    const name = color
      .replace(/^(?:--)?color[.-]/, "")
      .replace(/\.DEFAULT$/, "")
      .replaceAll(".", "-");
    const match = colors.find(entry => entry.name === name);
    if (!match) {
      throw new Error(
        `@razorwind/tailwindcss screenshots.color "${color}" is not a color in the generated theme. Use ${colors.map(entry => `"${entry.name}"`).join(", ") || "a theme with color tokens"}.`
      );
    }
    return match;
  }

  const usable = colors.filter(
    ({ value }) =>
      !/^(?:transparent|currentcolor|inherit|initial)$/i.test(value)
  );
  const match =
    PREFERRED_COLORS.map(name =>
      usable.find(entry => entry.name === name)
    ).find(Boolean) ?? usable[0];
  if (!match) {
    throw new Error(
      "@razorwind/tailwindcss found no color to show in the screenshot. Add a color token, or set screenshots.capture."
    );
  }

  return match;
}

function createProvider(color?: string): ScreenshotProvider {
  return browserScreenshots({
    scenes: [{ id: "card", alt: "Card with a heading on a theme color" }],
    packages: ["@tailwindcss/browser", "playwright-core"],
    viewport: { width: 480, height: 148 },
    load: async () => {
      const script = createRequire(import.meta.url).resolve(
        "@tailwindcss/browser"
      );
      const { chromium } = await import("playwright-core");

      return { chromium, script };
    },
    render: async (page, { files, theme }, { script }) => {
      const css = files[0]!.content;
      const { name, value } = pickCardColor(css, color);
      const hasImport = /@import\s+["']tailwindcss["']/.test(css);
      const prefix = /@import\s+["']tailwindcss["']\s+prefix\(([^)]+)\)/.exec(
        css
      )?.[1];
      const classes = (names: string) =>
        prefix
          ? names.replaceAll(/\S+/g, utility => `${prefix}:${utility}`)
          : names;

      // The compiler reports errors as unhandled rejections on the page.
      const failed = new Promise<never>((_, reject) => {
        page.on("pageerror", reject);
      });
      failed.catch(() => undefined);

      await page.setContent(`<!doctype html><meta charset="utf-8">
<article class="${classes(`m-6 rounded-lg bg-${name} p-6`)}">
  <h1 class="${classes("text-xl font-bold")}">Harbor</h1>
  <p>Three ships are docked.</p>
</article>`);
      await page.evaluate(
        source => {
          const style = document.createElement("style");
          style.type = "text/tailwindcss";
          style.textContent = source;
          document.head.append(style);
        },
        hasImport ? css : `@import "tailwindcss";\n${css}`
      );
      await page.addScriptTag({ path: script });
      await Promise.race([
        page.waitForFunction(
          () => document.querySelector("head > style:not([type])")?.textContent
        ),
        failed
      ]);

      const active = await page.evaluate(async expected => {
        await document.fonts.ready;
        const card = document.querySelector("article")!;
        const swatch = document.createElement("i");
        swatch.style.backgroundColor = expected;
        document.body.append(swatch);
        const [actual, wanted] = [card, swatch].map(
          element => getComputedStyle(element).backgroundColor
        );
        swatch.remove();

        // Pick black or white text, whichever is easier to read on the card.
        const canvas = document.createElement("canvas").getContext("2d")!;
        canvas.fillStyle = "white";
        canvas.fillRect(0, 0, 1, 1);
        canvas.fillStyle = actual!;
        canvas.fillRect(0, 0, 1, 1);
        const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;
        const brightness = 0.299 * red! + 0.587 * green! + 0.114 * blue!;
        card.style.color = brightness > 140 ? "black" : "white";

        return actual === wanted && actual !== "rgba(0, 0, 0, 0)";
      }, value);
      if (!active) {
        throw new Error(
          `Theme "${theme.displayName}" did not apply --color-${name} (${value}) to the card. Set screenshots.color to another theme color.`
        );
      }

      return page.screenshot({ animations: "disabled", fullPage: true });
    }
  });
}

const providers = new Map<string | undefined, ScreenshotProvider>();

/**
 * Built-in renderer for generated Tailwind CSS. Returns the same provider for
 * the same color, so split themes share one browser.
 */
export function tailwindScreenshots(color?: string): ScreenshotProvider {
  let provider = providers.get(color);
  if (!provider) {
    provider = createProvider(color);
    providers.set(color, provider);
  }

  return provider;
}
