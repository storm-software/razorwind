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
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { BundledLanguage, ThemeRegistration } from "shiki";

const SAMPLES: Record<string, string> = {
  typescript: `// Greet everyone on the list.
interface Person {
  name: string;
  visits: number;
}

export function greet(people: Person[]): string[] {
  return people
    .filter(person => person.visits > 0)
    .map(({ name }) => \`Welcome back, \${name}!\`);
}

const guests = [{ name: "Ada", visits: 3 }];
console.log(greet(guests));`,
  json: `{
  "name": "ocean",
  "private": true,
  "version": "1.4.0",
  "retries": 3,
  "homepage": null,
  "files": ["dist", "README.md"],
  "scripts": {
    "build": "tsc --project tsconfig.json"
  }
}`
};

/** Highlights sample code with the generated theme in headless Chromium. */
export const shikiScreenshots = browserScreenshots({
  scenes: [
    { id: "typescript", alt: "TypeScript with comments and strings" },
    { id: "json", alt: "JSON configuration" }
  ],
  packages: ["shiki", "playwright-core", "@fontsource/jetbrains-mono"],
  viewport: { width: 720, height: 480 },
  load: async () => {
    const font = createRequire(import.meta.url).resolve(
      "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2"
    );
    const [{ createHighlighter }, { chromium }, fontBytes] = await Promise.all([
      import("shiki"),
      import("playwright-core"),
      readFile(font)
    ]);

    return { createHighlighter, chromium, font: fontBytes.toString("base64") };
  },
  render: async (page, { example, files }, { createHighlighter, font }) => {
    const theme = JSON.parse(files[0]!.content) as ThemeRegistration & {
      name: string;
    };
    const options = {
      lang: example.id as BundledLanguage,
      theme: theme.name
    };
    const code = SAMPLES[example.id]!;
    const highlighter = await createHighlighter({
      themes: [theme],
      langs: [example.id]
    });
    const html = highlighter.codeToHtml(code, options);
    const { bg } = highlighter.codeToTokens(code, options);
    highlighter.dispose();

    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: "Screenshot Mono"; src: url(data:font/woff2;base64,${font}); }
body { margin: 0; }
pre { margin: 0; padding: 24px; font: 14px/1.6 "Screenshot Mono"; font-variant-ligatures: none; }
code { font: inherit; }
</style>${html}`);

    const active = await page.evaluate(async background => {
      await document.fonts.load('14px "Screenshot Mono"');
      const pre = document.querySelector("pre")!;
      const expected = document.createElement("i");
      expected.style.backgroundColor = background ?? "";
      document.body.append(expected);
      const colors = [pre, expected].map(
        element => getComputedStyle(element).backgroundColor
      );
      expected.remove();
      return {
        theme: pre.className,
        font: document.fonts.check('14px "Screenshot Mono"'),
        background: colors[0] === colors[1] && colors[0] !== "rgba(0, 0, 0, 0)"
      };
    }, bg);
    if (active.theme !== `shiki ${theme.name}` || !active.background) {
      throw new Error(
        `Theme "${theme.name}" did not apply its background (${bg ?? "none"}). Use a color that works outside your app, not a CSS variable.`
      );
    }
    if (!active.font) {
      throw new Error("The screenshot font did not load.");
    }

    return page.locator("pre").screenshot({ animations: "disabled" });
  }
});
