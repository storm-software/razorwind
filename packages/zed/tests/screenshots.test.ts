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
import { generateZedExtension } from "../src/generate";
import type { ZedPluginOptions, ZedThemeVariant } from "../src/types";

const variant = (
  name: string,
  appearance: "dark" | "light",
  background: string,
  keyword: string
): ZedThemeVariant => ({
  name,
  appearance,
  style: {
    "editor.background": background,
    "editor.foreground": "#808080",
    syntax: { keyword: { color: keyword } }
  }
});
const day = variant("Acme Day", "light", "#fdf6e3", "#d33682");
const night = variant("Acme Night", "dark", "#0d1b2aff", "#ffb703");

const generate = (
  themes: ZedThemeVariant[],
  screenshots: ZedPluginOptions["screenshots"]
) =>
  generateZedExtension(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    {
      id: "acme",
      mapTheme: () => ({ name: "Acme", author: "Acme", themes }),
      screenshots
    }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name => name.startsWith("razorwind-zed-"));

describe("Zed screenshot setup", () => {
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
          generate([variant("Glass", "dark", "#0d1b2a80", "#ffb703")], {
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
      ).rejects.toThrow(
        /closed before it showed the theme.*not the zed command/s
      );
      expect(await leftovers()).toEqual([]);
    }
  );
});

const executablePath = process.env.ZED_PATH;
const browser = executablePath
  ? await chromium.launch().catch(() => undefined)
  : undefined;
afterAll(async () => browser?.close());

// Opens the real app, so set ZED_PATH to run it.
describe.skipIf(!executablePath || !browser)("built-in Zed editor", () => {
  it("shows each theme in a file and follows a color change", async () => {
    const capture = async (...themes: ZedThemeVariant[]) => {
      const { assets } = await materializeScreenshots(
        generate(themes, { executablePath, timeout: 60_000 })
      );
      return assets.map(
        ({ path, bytes }) => [path, Buffer.from(bytes)] as const
      );
    };

    const first = await capture(day, night);
    expect(first.map(([path]) => path)).toEqual([
      "zed-extension/screenshots/acme-day/editor.png",
      "zed-extension/screenshots/acme-night/editor.png"
    ]);
    expect((await cardColors(browser!, first[0]![1])).colors).toEqual(
      expect.arrayContaining(["#fdf6e3", "#d33682"])
    );
    expect((await cardColors(browser!, first[1]![1])).colors).toEqual(
      expect.arrayContaining(["#0d1b2a", "#ffb703"])
    );

    const [[, changed]] = (await capture(
      variant("Acme Night", "dark", "#2b0d2a", "#ffb703")
    )) as [[string, Buffer]];
    expect((await cardColors(browser!, changed)).colors).toContain("#2b0d2a");
    expect(await leftovers()).toEqual([]);
  }, 150_000);

  it("stops the app and removes its profile when time runs out", async () => {
    await expect(
      materializeScreenshots(generate([day], { executablePath, timeout: 1200 }))
    ).rejects.toThrow(/timed out after 1200 ms/);
    expect(await leftovers()).toEqual([]);
  }, 30_000);
});
