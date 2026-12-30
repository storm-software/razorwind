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
import { spawnSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateGhosttyTheme } from "../src/generate";
import type { GhosttyPluginOptions, GhosttyTheme } from "../src/types";

const slot = (name: string, index: number) =>
  `#${(index * 15 + 10).toString(16).padStart(2, "0")}40${name === "day" ? "a0" : "60"}`;
const palette = (name: string) =>
  Array.from({ length: 16 }, (_, index) => slot(name, index));
const theme = (name: string, background?: string): GhosttyTheme => ({
  name,
  background,
  foreground: "#808080",
  // One color per slot, so the test can tell them apart.
  palette: palette(name),
  config: { "background-opacity": "0.5" }
});
const day = theme("day", "#fdf6e3");
const night = theme("night", "#0d1b2a");

const generate = (
  themes: GhosttyTheme[],
  screenshots: GhosttyPluginOptions["screenshots"]
) =>
  generateGhosttyTheme(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { mapTheme: () => themes, screenshots }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name =>
    name.startsWith("razorwind-ghostty-")
  );

describe("Ghostty screenshot setup", () => {
  it("needs a program or a capture function", () => {
    expect(() => generate([day], true)).toThrow(
      /Set screenshots\.executablePath/
    );
    expect(() =>
      generate([day], {
        examples: [{ id: "app", alt: "App" }],
        capture: async () => new Uint8Array()
      })
    ).not.toThrow();
  });

  it.skipIf(process.platform !== "linux")(
    "rejects a theme without a solid background",
    async () => {
      await expect(
        materializeScreenshots(
          generate([theme("plain")], {
            executablePath: process.execPath
          })
        )
      ).rejects.toThrow(/must be a solid color/);
      expect(await leftovers()).toEqual([]);
    }
  );

  it.skipIf(process.platform !== "linux" || spawnSync("Xvfb").error)(
    "explains a program that closes at once",
    async () => {
      await expect(
        materializeScreenshots(
          generate([day], { executablePath: process.execPath })
        )
      ).rejects.toThrow(/closed before it showed the theme.*needs OpenGL/s);
      expect(await leftovers()).toEqual([]);
    }
  );
});

const executablePath = process.env.GHOSTTY_PATH;
const browser = executablePath
  ? await chromium.launch().catch(() => undefined)
  : undefined;
afterAll(async () => browser?.close());

// Opens the real app, so set GHOSTTY_PATH to run it.
describe.skipIf(!executablePath || !browser)(
  "built-in Ghostty terminal",
  () => {
    it("shows each palette and follows a color change", async () => {
      const capture = async (...themes: GhosttyTheme[]) => {
        const { assets } = await materializeScreenshots(
          generate(themes, { executablePath, timeout: 60_000 })
        );
        return assets.map(
          ({ path, bytes }) => [path, Buffer.from(bytes)] as const
        );
      };

      const first = await capture(day, night);
      expect(first.map(([path]) => path)).toEqual([
        "ghostty-themes/screenshots/day/palette.png",
        "ghostty-themes/screenshots/night/palette.png"
      ]);
      expect((await cardColors(browser!, first[0]![1])).colors).toEqual(
        expect.arrayContaining(["#fdf6e3", ...palette("day")])
      );
      expect((await cardColors(browser!, first[1]![1])).colors).toEqual(
        expect.arrayContaining(["#0d1b2a", ...palette("night")])
      );

      const [[, changed]] = (await capture(theme("night", "#2b0d2a"))) as [
        [string, Buffer]
      ];
      expect((await cardColors(browser!, changed)).colors).toContain("#2b0d2a");
      expect(await leftovers()).toEqual([]);
    }, 150_000);

    it("stops the app and removes its profile when time runs out", async () => {
      await expect(
        materializeScreenshots(
          generate([day], { executablePath, timeout: 1200 })
        )
      ).rejects.toThrow(/timed out after 1200 ms/);
      expect(await leftovers()).toEqual([]);
    }, 30_000);
  }
);
