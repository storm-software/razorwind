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
import { readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateTokenDocs } from "../src/generate";
import type { StorybookThemeResult } from "../src/types";

const generate = (themes: StorybookThemeResult) =>
  generateTokenDocs(
    {
      components: {},
      icons: {},
      fonts: {},
      tokens: {}
    } as unknown as Schema,
    { mapTheme: () => themes, screenshots: true }
  );
const capture = async (themes: StorybookThemeResult) => {
  const { assets } = await materializeScreenshots(generate(themes));
  return assets.map(({ path, bytes }) => [path, Buffer.from(bytes)] as const);
};
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name =>
    name.startsWith("razorwind-storybook-")
  );

const light = { base: "light", brandTitle: "Acme", appBg: "#fdf6e3" } as const;
const dark = { base: "dark", brandTitle: "Acme", appBg: "#0d1b2a" } as const;

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

describe.skipIf(!browser)("built-in Storybook manager", () => {
  it("shows each theme in the record and follows a color change", async () => {
    const first = await capture({ light, dark });
    expect(first.map(([path]) => path)).toEqual([
      "storybook/tokens/screenshots/light/manager.png",
      "storybook/tokens/screenshots/dark/manager.png"
    ]);
    expect((await cardColors(browser!, first[0]![1])).corner).toBe("#fdf6e3");
    expect((await cardColors(browser!, first[1]![1])).corner).toBe("#0d1b2a");

    const second = await capture({
      light,
      dark: { ...dark, appBg: "#2b0d2a" }
    });
    expect(second[0]![1].equals(first[0]![1])).toBe(true);
    expect((await cardColors(browser!, second[1]![1])).corner).toBe("#2b0d2a");
    expect(await leftovers()).toEqual([]);
  }, 60_000);

  it("shows a single theme with a remote logo", async () => {
    const [[, image]] = (await capture({
      ...light,
      brandImage: "https://example.com/logo.svg"
    })) as [[string, Buffer]];
    expect((await cardColors(browser!, image)).corner).toBe("#fdf6e3");
  }, 60_000);

  it.each([
    ["no theme", "export const theme = {};", /does not export a "light" theme/],
    ["a syntax error", "export default {", /could not build.*theme\.ts/s]
  ])(
    "reports a file with %s",
    async (_name, content, message) => {
      const documents = generate({ light, dark });
      const path = "storybook/tokens/theme.ts";
      documents[path] = {
        ...documents[path]!,
        chunks: [{ ...documents[path]!.chunks[0]!, content }]
      };
      await expect(materializeScreenshots(documents)).rejects.toThrow(message);
      expect(await leftovers()).toEqual([]);
    },
    60_000
  );
});
