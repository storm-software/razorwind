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
import { generateChromeTheme } from "../src/generate";
import type { ChromePluginOptions, ChromeTheme } from "../src/types";

const colors = {
  frame: "#0d1b2a",
  toolbar: "#1b263b",
  tab_text: "#ffb703",
  tab_background_text: "#8ecae6",
  bookmark_text: "#f1faee",
  toolbar_button_icon: "#4cc9f0",
  omnibox_background: "#0b132b",
  ntp_background: "#14213d",
  ntp_text: "#ff70a6"
};
const theme = (name: string, changes?: Partial<ChromeTheme>): ChromeTheme => ({
  name,
  colors,
  // The plugin does not generate this file.
  icons: { "128": "icon.png" },
  ...changes
});

const generate = (
  themes: ChromeTheme[],
  screenshots: ChromePluginOptions["screenshots"]
) =>
  generateChromeTheme(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { mapTheme: () => themes, screenshots }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name =>
    name.startsWith("razorwind-chrome-")
  );

describe("Chrome screenshot setup", () => {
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
    "rejects a theme it cannot show or check",
    async () => {
      const capture = async (changes: Partial<ChromeTheme>) =>
        materializeScreenshots(
          generate([theme("night", changes)], {
            executablePath: process.execPath
          })
        );
      await expect(
        capture({ images: { theme_frame: "frame.png" } })
      ).rejects.toThrow(/cannot show themes with images/);
      await expect(
        capture({ colors: { tab_text: "#ffffff" } })
      ).rejects.toThrow(/sets neither/);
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
      ).rejects.toThrow(/closed before it showed the theme.*for Testing/s);
      expect(await leftovers()).toEqual([]);
    }
  );
});

const executablePath = process.env.CHROME_PATH;
const browser = executablePath
  ? await chromium.launch().catch(() => undefined)
  : undefined;
afterAll(async () => browser?.close());

// Opens the real app, so set CHROME_PATH to run it.
describe.skipIf(!browser)("built-in Chrome window", () => {
  it("shows every color and follows a change", async () => {
    const { assets } = await materializeScreenshots(
      generate(
        [
          theme("night"),
          theme("plum", {
            colors: { ...colors, frame: "#2b0d2a", toolbar: "#4a1942" }
          }),
          // Chrome picks the frame itself.
          theme("bare", { colors: { toolbar: "#0b6e4f" } })
        ],
        { executablePath, timeout: 60_000 }
      )
    );
    expect(assets.map(({ path }) => path)).toEqual([
      "chrome-themes/screenshots/night/toolbar.png",
      "chrome-themes/screenshots/plum/toolbar.png",
      "chrome-themes/screenshots/bare/toolbar.png"
    ]);

    const [night, plum, bare] = await Promise.all(
      assets.map(
        async ({ bytes }) => (await cardColors(browser!, bytes)).colors
      )
    );
    expect(night).toEqual(expect.arrayContaining(Object.values(colors)));
    expect(plum).toEqual(expect.arrayContaining(["#2b0d2a", "#4a1942"]));
    expect(plum).not.toContain("#0d1b2a");
    expect(bare).toContain("#0b6e4f");
    expect(await leftovers()).toEqual([]);
  }, 120_000);

  it("stops Chrome and removes its profile when time runs out", async () => {
    await expect(
      materializeScreenshots(
        generate([theme("night")], { executablePath, timeout: 700 })
      )
    ).rejects.toThrow(/timed out after 700 ms/);
    expect(await leftovers()).toEqual([]);
  }, 30_000);
});
