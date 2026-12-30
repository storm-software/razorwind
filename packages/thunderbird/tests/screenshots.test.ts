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
import { generateThunderbirdTheme } from "../src/generate";
import type { ThunderbirdPluginOptions, ThunderbirdTheme } from "../src/types";

const colors = {
  frame: "#0d1b2a",
  toolbar: "#1b263b",
  toolbar_text: "#ffb703",
  toolbar_field: "#0b132b",
  tab_selected: "#5a189a",
  tab_text: "#80ed99",
  tab_line: "#ff006e",
  sidebar: "#14213d",
  sidebar_text: "#ff70a6"
};
const theme = (
  name: string,
  changes?: Partial<ThunderbirdTheme>
): ThunderbirdTheme => ({
  name,
  gecko: { id: `${name}@acme.example` },
  colors,
  // The plugin does not generate this file.
  icons: { "128": "icon.png" },
  ...changes
});

const generate = (
  themes: ThunderbirdTheme[],
  screenshots: ThunderbirdPluginOptions["screenshots"]
) =>
  generateThunderbirdTheme(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { mapTheme: () => themes, screenshots }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name =>
    name.startsWith("razorwind-thunderbird-")
  );

describe("Thunderbird screenshot setup", () => {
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
    "rejects a theme without a color to check",
    async () => {
      await expect(
        materializeScreenshots(
          generate([theme("night", { colors: { tab_text: "#ffffff" } })], {
            executablePath: process.execPath
          })
        )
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
      ).rejects.toThrow(
        /closed before it showed the theme.*that Thunderbird starts/s
      );
      expect(await leftovers()).toEqual([]);
    }
  );
});

const executablePath = process.env.THUNDERBIRD_PATH;
const browser = executablePath
  ? await chromium.launch().catch(() => undefined)
  : undefined;
afterAll(async () => browser?.close());

// Opens the real app, so set THUNDERBIRD_PATH to run it.
describe.skipIf(!browser)("built-in Thunderbird window", () => {
  it("shows every color and follows a change", async () => {
    const { assets } = await materializeScreenshots(
      generate(
        [
          theme("night"),
          theme("plum", {
            colors: { ...colors, frame: "#2b0d2a", toolbar: "#4a1942" }
          }),
          // Thunderbird picks the other colors itself.
          theme("bare", { colors: { frame: "#0b6e4f" } })
        ],
        { executablePath, timeout: 60_000 }
      )
    );
    expect(assets.map(({ path }) => path)).toEqual([
      "thunderbird-themes/screenshots/night/mail.png",
      "thunderbird-themes/screenshots/plum/mail.png",
      "thunderbird-themes/screenshots/bare/mail.png"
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

  it("stops Thunderbird and removes its profile when time runs out", async () => {
    await expect(
      materializeScreenshots(
        generate([theme("night")], { executablePath, timeout: 700 })
      )
    ).rejects.toThrow(/timed out after 700 ms/);
    expect(await leftovers()).toEqual([]);
  }, 30_000);
});
