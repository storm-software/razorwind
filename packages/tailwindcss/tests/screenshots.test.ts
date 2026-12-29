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

import type { Schema } from "@razorwind/core/schema";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { generateTailwindCss } from "../src/generate";
import { captureCard } from "./fixtures/capture-card";

const capture = async (primary: string) => {
  const { assets } = await materializeScreenshots(
    await generateTailwindCss(
      {
        components: {},
        icons: {},
        fonts: {},
        tokens: { color: { $type: "color", primary: { $value: primary } } }
      } as Schema,
      {
        cssPath: "src/app.css",
        screenshots: {
          examples: [{ id: "card", alt: "Card" }],
          capture: captureCard
        }
      }
    )
  );
  return Buffer.from(assets[0]!.bytes);
};

const browser = await chromium.launch().catch(() => undefined);
await browser?.close();

it("matches the example in the screenshot guide", async () => {
  // Prettier drops semicolons from code in Markdown.
  const read = async (path: string) =>
    (await readFile(resolve(import.meta.dirname, path), "utf8")).replaceAll(
      /;$/gm,
      ""
    );
  const fixture = await read("fixtures/capture-card.ts");

  expect(await read("../../core/docs/guides/screenshots.md")).toContain(
    fixture.slice(fixture.indexOf("import type"))
  );
});

describe.skipIf(!browser)("rendered Tailwind component", () => {
  it("uses the generated theme and follows a color change", async () => {
    const blue = await capture("#0066cc");
    expect((await capture("#0066cc")).equals(blue)).toBe(true);
    expect((await capture("#cc0066")).equals(blue)).toBe(false);
  }, 60_000);
});
