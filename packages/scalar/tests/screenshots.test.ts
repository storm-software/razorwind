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
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { generateScalarTheme } from "../src/generate";
import type { ScalarTheme } from "../src/types";

const spec = { components: {}, icons: {}, fonts: {}, tokens: {} } as Schema;
const light = { "background-1": "#fdf6e3", "color-1": "#073642" };
const dark = { "background-1": "#0d1b2a", "color-1": "#e0e1dd" };

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

const capture = async (theme: ScalarTheme, ...ids: string[]) =>
  materializeScreenshots(
    generateScalarTheme(spec, {
      mapTheme: () => theme,
      screenshots: { examples: ids.map(id => ({ id, alt: id })) }
    })
  );

describe.skipIf(!browser)("built-in scalar renderer", () => {
  it("shows both modes, repeatably, and follows a color change", async () => {
    const theme = { name: "harbor", light, dark };
    const first = await capture(theme, "light", "dark", "reference");
    const [day, night, reference] = first.assets.map(({ bytes }) =>
      Buffer.from(bytes)
    );
    expect(day!.equals(night!)).toBe(false);
    // A theme with a light mode opens in light mode.
    expect(reference!.equals(day!)).toBe(true);

    const second = await capture(
      { ...theme, dark: { ...dark, "background-1": "#2b0d2a" } },
      "light",
      "dark"
    );
    expect(day!.equals(second.assets[0]!.bytes)).toBe(true);
    expect(night!.equals(second.assets[1]!.bytes)).toBe(false);
  }, 60_000);

  it("opens a dark-only theme in dark mode and rejects its light mode", async () => {
    const theme = { name: "night", dark };
    const { assets } = await capture(theme, "reference", "dark");
    expect(Buffer.from(assets[0]!.bytes).equals(assets[1]!.bytes)).toBe(true);
    await expect(capture(theme, "light")).rejects.toThrow(
      /sets no Scalar variables in light mode/
    );
  }, 60_000);
});
