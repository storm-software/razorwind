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
import { generateSandpackTheme } from "../src/generate";
import type { SandpackTheme } from "../src/types";

const theme = (
  name: string,
  surface1: string,
  keyword: string,
  string: string
): SandpackTheme => ({
  name,
  colors: { surface1, surface2: "#808080", base: "#808080" },
  syntax: { plain: "#808080", keyword, string: { color: string } }
});
const day = theme("day", "#fdf6e3", "#d33682", "#2aa198");
const night = theme("night", "#0d1b2a", "#ffb703", "#8ecae6");

const generate = (themes: SandpackTheme[], cwd?: string) =>
  generateSandpackTheme(
    {
      // Usage demos are extra files, and the renderer must ignore them.
      components: {
        button: {
          name: "Button",
          usage: [{ path: "button.tsx", content: "<Button />" }]
        }
      },
      icons: {},
      fonts: {},
      tokens: {}
    } as unknown as Schema,
    { mapTheme: () => themes, screenshots: true },
    cwd ?? resolve(import.meta.dirname, "..")
  );
const capture = async (themes: SandpackTheme[]) => {
  const { assets } = await materializeScreenshots(generate(themes));
  return assets.map(({ path, bytes }) => [path, Buffer.from(bytes)] as const);
};

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

describe("Sandpack editor setup", () => {
  it("reports packages missing from the project", async () => {
    // `pnpm exec` sets NODE_PATH, so Node can find them here but Vite cannot.
    await expect(materializeScreenshots(generate([day], "/"))).rejects.toThrow(
      /react-dom/
    );
  });
});

describe.skipIf(!browser)("built-in Sandpack editor", () => {
  it("shows each theme and follows a color change", async () => {
    const first = await capture([day, night]);
    expect(first.map(([path]) => path)).toEqual([
      "sandpack/screenshots/day/editor.png",
      "sandpack/screenshots/night/editor.png"
    ]);
    for (const [index, colors] of [
      ["#fdf6e3", "#d33682", "#2aa198"],
      ["#0d1b2a", "#ffb703", "#8ecae6"]
    ].entries()) {
      expect((await cardColors(browser!, first[index]![1])).colors).toEqual(
        expect.arrayContaining(colors)
      );
    }

    const second = await capture([
      day,
      theme("night", "#2b0d2a", "#ffb703", "#8ecae6")
    ]);
    expect(second[0]![1].equals(first[0]![1])).toBe(true);
    expect((await cardColors(browser!, second[1]![1])).colors).toContain(
      "#2b0d2a"
    );
  }, 60_000);

  it("shows a partial theme and rejects a color that did not apply", async () => {
    await expect(capture([{ name: "partial" }])).resolves.toHaveLength(1);
    await expect(
      capture([theme("broken", "not-a-color", "#d33682", "#2aa198")])
    ).rejects.toThrow(/did not apply its surface1/);
  }, 60_000);
});
