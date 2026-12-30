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
import { generateVivaldiTheme } from "../src/generate";
import type { VivaldiPluginOptions, VivaldiTheme } from "../src/types";

const theme = (
  name: string,
  changes?: Partial<VivaldiTheme>
): VivaldiTheme => ({
  name,
  colorBg: "#1b263b",
  colorFg: "#ffb703",
  // Vivaldi turns it black when the default contrast is not 0.
  colorAccentBg: "#0d1b2a",
  colorHighlightBg: "#4cc9f0",
  colorWindowBg: "#5a189a",
  ...changes
});

const generate = (
  themes: VivaldiTheme[],
  screenshots: VivaldiPluginOptions["screenshots"]
) =>
  generateVivaldiTheme(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { mapTheme: () => themes, screenshots }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name =>
    name.startsWith("razorwind-vivaldi-")
  );

describe("Vivaldi screenshot setup", () => {
  it("needs a program or a capture function", () => {
    expect(() => generate([theme("night")], true)).toThrow(
      /Set screenshots\.executablePath/
    );
    expect(() =>
      generate([theme("night")], {
        examples: [{ id: "app", alt: "App" }],
        capture: async () => new Uint8Array()
      })
    ).not.toThrow();
  });

  it.skipIf(process.platform !== "linux")(
    "rejects a theme with a background image",
    async () => {
      await expect(
        materializeScreenshots(
          generate([theme("night", { backgroundImage: "sea.png" })], {
            executablePath: process.execPath
          })
        )
      ).rejects.toThrow(/cannot show themes with a background image/);
      expect(await leftovers()).toEqual([]);
    }
  );

  it.skipIf(process.platform !== "linux" || spawnSync("Xvfb").error)(
    "explains a program that closes at once",
    async () => {
      await expect(
        materializeScreenshots(
          generate([theme("night")], { executablePath: process.execPath })
        )
      ).rejects.toThrow(
        /closed before it showed the theme.*that Vivaldi starts/s
      );
      expect(await leftovers()).toEqual([]);
    }
  );
});

const executablePath = process.env.VIVALDI_PATH;
const browser = executablePath
  ? await chromium.launch().catch(() => undefined)
  : undefined;
afterAll(async () => browser?.close());

// Opens the real app, so set VIVALDI_PATH to run it.
describe.skipIf(!browser)("built-in Vivaldi window", () => {
  it("shows every color and follows a change", async () => {
    const { assets } = await materializeScreenshots(
      generate(
        [
          theme("night"),
          theme("plum", { colorBg: "#2b0d2a" }),
          // Only what every theme needs.
          { name: "day", colorBg: "#fdf6e3", colorFg: "#586e75" }
        ],
        { executablePath, timeout: 60_000 }
      )
    );
    expect(assets.map(({ path }) => path)).toEqual([
      "vivaldi-themes/screenshots/night/toolbar.png",
      "vivaldi-themes/screenshots/plum/toolbar.png",
      "vivaldi-themes/screenshots/day/toolbar.png"
    ]);

    const [night, plum, day] = await Promise.all(
      assets.map(
        async ({ bytes }) => (await cardColors(browser!, bytes)).colors
      )
    );
    expect(night).toEqual(
      expect.arrayContaining([
        "#1b263b",
        "#ffb703",
        "#0d1b2a",
        "#4cc9f0",
        "#5a189a"
      ])
    );
    expect(plum).toContain("#2b0d2a");
    expect(plum).not.toContain("#1b263b");
    expect(day).toEqual(expect.arrayContaining(["#fdf6e3", "#586e75"]));
    expect(await leftovers()).toEqual([]);
  }, 120_000);

  it("stops Vivaldi and removes its profile when time runs out", async () => {
    await expect(
      materializeScreenshots(
        generate([theme("night")], { executablePath, timeout: 700 })
      )
    ).rejects.toThrow(/timed out after 700 ms/);
    expect(await leftovers()).toEqual([]);
  }, 30_000);
});
