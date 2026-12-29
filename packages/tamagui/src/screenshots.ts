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

/** What the preview script reports about the theme it rendered. */
interface Preview {
  surface?: string;
  text?: string;
}

/** Render a card in one theme. Colors come from Tamagui's own theme context. */
function renderEntry(
  configPath: string,
  tamaguiModule: string,
  theme: string
): string {
  return `
import { createRoot } from "react-dom/client";
import { TamaguiProvider, Text, View, useTheme } from ${JSON.stringify(tamaguiModule)};
import * as generated from ${JSON.stringify(configPath)};

const config = generated.config;
const values = config.themes[${JSON.stringify(theme)}] ?? {};
const pick = names => names.find(name => values[name]);
const surface = pick(["background", "surface", "bg"]);
const text = pick(["foreground", "text", "fg", "color"]);
const accent = pick(["primary", "brand", "accent"]);
globalThis.preview = {
  surface: values[surface]?.val,
  text: values[text]?.val
};

function Card() {
  const theme = useTheme();
  const color = name => theme[name]?.get();
  return (
    <View id="card" backgroundColor={color(surface)} padding={24}>
      <Text id="title" color={color(text)} fontSize={28}>Harbor</Text>
      <Text color={color(text)} fontSize={16} marginTop={8}>Three ships are docked.</Text>
      {accent && <View backgroundColor={color(accent)} borderRadius={8} height={8} marginTop={16} />}
    </View>
  );
}

if (surface && text) {
  createRoot(document.getElementById("root")).render(
    <TamaguiProvider config={config} defaultTheme=${JSON.stringify(theme)}>
      <Card />
    </TamaguiProvider>
  );
}`;
}

/**
 * Built-in renderer for a generated Tamagui config.
 *
 * @param root - Project directory whose installed packages render the config.
 */
export function tamaguiScreenshots(root: string): ScreenshotProvider {
  return browserScreenshots({
    scenes: [{ id: "card", alt: "Card with a heading and an accent bar" }],
    packages: ["playwright-core", "vite", "react", "react-dom"],
    viewport: { width: 480, height: 150 },
    load: async () => {
      createRequire(join(root, "package.json")).resolve("react-dom/client");
      const [{ chromium }, { build }] = await Promise.all([
        import("playwright-core"),
        import("vite")
      ]);

      return { build, chromium };
    },
    render: async (page, { files, theme }, { build }) => {
      const { content } = files[0]!;
      const tamaguiModule =
        /import \{[^}]*\bcreateTamagui\b[^}]*\} from ["']([^"']+)["']/.exec(
          content
        )?.[1] ?? "tamagui";
      const name = theme.member === "dark" ? "dark" : "light";
      const { script, styles } = await bundlePreview({
        build,
        root,
        // Keep the config at its real path, so its relative imports resolve.
        modules: {
          [files[0]!.path]: content,
          "razorwind-preview.tsx": renderEntry(
            join(root, files[0]!.path),
            tamaguiModule,
            name
          )
        },
        entry: "razorwind-preview.tsx"
      });

      await page.setContent(
        `<!doctype html><meta charset="utf-8"><style>body { margin: 0; font-family: sans-serif; }\n${styles}</style><div id="root"></div>`
      );
      const expected = await failOnPageError(page, async () => {
        await page.addScriptTag({ content: script });
        const { preview } = await page.evaluate(() => ({
          preview: (globalThis as unknown as { preview: Preview }).preview
        }));
        if (!preview.surface || !preview.text) {
          throw new Error(
            `The generated "${name}" theme has no ${preview.surface ? "text" : "background"} color to show. Add a "color.${preview.surface ? "foreground" : "background"}" token, or set screenshots.capture.`
          );
        }
        await page.waitForSelector("#title");
        await page.evaluate(async () => document.fonts.ready);

        return preview;
      });

      const active = await page.evaluate(({ surface, text }) => {
        const swatch = document.createElement("i");
        document.body.append(swatch);
        swatch.style.color = text!;
        swatch.style.backgroundColor = surface!;
        const wanted = getComputedStyle(swatch);
        const card = getComputedStyle(document.querySelector("#card")!);
        const title = getComputedStyle(document.querySelector("#title")!);
        const same =
          card.backgroundColor === wanted.backgroundColor &&
          card.backgroundColor !== "rgba(0, 0, 0, 0)" &&
          title.color === wanted.color;
        swatch.remove();

        return same;
      }, expected);
      if (!active) {
        throw new Error(
          `Theme "${theme.displayName}" did not apply its colors to the card (background ${expected.surface}, text ${expected.text}).`
        );
      }

      return page.locator("#card").screenshot({ animations: "disabled" });
    }
  });
}
