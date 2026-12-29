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
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateTamaguiConfig } from "../src/generate";
import type { TamaguiPluginOptions } from "../src/types";

const theme = (colors: Record<string, string>) => ({
  color: {
    $type: "color",
    ...Object.fromEntries(
      Object.entries(colors).map(([name, $value]) => [name, { $value }])
    )
  }
});
const light = theme({
  background: "#fdf6e3",
  foreground: "#073642",
  primary: "#d33682"
});
const dark = theme({
  background: "#0d1b2a",
  foreground: "#e0e1dd",
  primary: "#ffb703"
});

const capture = async (
  tokens: object,
  options: Partial<TamaguiPluginOptions> = {}
) => {
  const { assets } = await materializeScreenshots(
    generateTamaguiConfig(
      { components: {}, icons: {}, fonts: {}, tokens } as unknown as Schema,
      { screenshots: true, ...options },
      resolve(import.meta.dirname, "..")
    )
  );
  return assets.map(({ path, bytes }) => [path, Buffer.from(bytes)] as const);
};

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

describe.skipIf(!browser)("built-in Tamagui card", () => {
  it.each(["v2", "v3"] as const)(
    "shows each %s theme and follows a color change",
    async target => {
      const first = await capture({ light, dark }, { target });
      expect(first.map(([path]) => path)).toEqual([
        "screenshots/light/card.png",
        "screenshots/dark/card.png"
      ]);
      const [day, night] = [
        await cardColors(browser!, first[0]![1]),
        await cardColors(browser!, first[1]![1])
      ];
      expect(day.corner).toBe("#fdf6e3");
      expect(day.colors).toEqual(
        expect.arrayContaining(["#073642", "#d33682"])
      );
      expect(night.corner).toBe("#0d1b2a");
      expect(night.colors).toEqual(
        expect.arrayContaining(["#e0e1dd", "#ffb703"])
      );

      const second = await capture(
        {
          light,
          dark: theme({ background: "#2b0d2a", foreground: "#ffffff" })
        },
        { target }
      );
      expect(second[0]![1].equals(first[0]![1])).toBe(true);
      expect((await cardColors(browser!, second[1]![1])).corner).toBe(
        "#2b0d2a"
      );
    },
    60_000
  );

  it("shows a single unnamed theme and skips shared token sets", async () => {
    expect((await capture(light)).map(([path]) => path)).toEqual([
      "screenshots/tamagui.config/card.png"
    ]);
    expect(
      (await capture({ base: theme({ blue: "#0066cc" }), light, dark })).map(
        ([path]) => path
      )
    ).toEqual(["screenshots/light/card.png", "screenshots/dark/card.png"]);
  }, 60_000);

  it("reports a module that is not installed", async () => {
    await expect(
      capture(light, { importConfig: "./missing-config" })
    ).rejects.toThrow(/missing-config/);
  }, 60_000);

  it("reports React missing from the project", async () => {
    await expect(
      materializeScreenshots(
        generateTamaguiConfig(
          { components: {}, icons: {}, fonts: {}, tokens: light } as never,
          { screenshots: true },
          "/"
        )
      )
    ).rejects.toThrow(/react-dom\/client/);
  }, 60_000);
});
