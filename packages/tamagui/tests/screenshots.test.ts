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
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { generateTamaguiConfig } from "../src/generate";
import { captureCard } from "./fixtures/capture-card";

const theme = (background: string, foreground: string, primary: string) => ({
  color: {
    $type: "color",
    background: { $value: background },
    foreground: { $value: foreground },
    primary: { $value: primary }
  },
  spacing: {
    $type: "dimension",
    md: { $value: { value: 16, unit: "px" } }
  },
  radius: { $type: "dimension", md: { $value: { value: 8, unit: "px" } } }
});

const capture = async (darkPrimary: string) => {
  const { assets } = await materializeScreenshots(
    generateTamaguiConfig(
      {
        components: {},
        icons: {},
        fonts: {},
        tokens: {
          light: theme("#fdf6e3", "#073642", "#d33682"),
          dark: theme("#0d1b2a", "#e0e1dd", darkPrimary)
        }
      } as unknown as Schema,
      {
        outputPath: "tamagui.config.ts",
        screenshots: {
          examples: [{ id: "card", alt: "Card" }],
          capture: captureCard
        }
      }
    )
  );
  return assets.map(({ path, bytes }) => [path, Buffer.from(bytes)] as const);
};

const browser = await chromium.launch().catch(() => undefined);
await browser?.close();

describe.skipIf(!browser)("rendered Tamagui component", () => {
  it("shows each theme and follows a color change", async () => {
    const [light, dark] = await capture("#ffb703");
    expect([light![0], dark![0]]).toEqual([
      "screenshots/light/card.png",
      "screenshots/dark/card.png"
    ]);
    expect(light![1].equals(dark![1])).toBe(false);

    const [sameLight, newDark] = await capture("#00ff88");
    expect(sameLight![1].equals(light![1])).toBe(true);
    expect(newDark![1].equals(dark![1])).toBe(false);
  }, 60_000);
});
