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
import { generateZshTheme } from "../src/generate";
import type { ZshPluginOptions, ZshTheme } from "../src/types";

const theme = (name: string, directory: string): ZshTheme => ({
  name,
  displayContext: true,
  colors: {
    success: "#80b918",
    error: "#e63946",
    directory,
    git: "#4cc9f0",
    gitClean: "#aacc00",
    gitDirty: "#ffb703",
    context: "#b5179e"
  }
});
const plain = theme("plain", "#4895ef");

const generate = (
  themes: ZshTheme[],
  screenshots: ZshPluginOptions["screenshots"]
) =>
  generateZshTheme(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { mapTheme: () => themes, screenshots }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name => name.startsWith("razorwind-zsh-"));

describe("Zsh screenshot setup", () => {
  it("needs both programs or a capture function", () => {
    expect(() =>
      generate([plain], { terminalPath: "/usr/bin/ghostty" })
    ).toThrow(/screenshots\.ohMyZshPath/);
    expect(() =>
      generate([plain], {
        examples: [{ id: "app", alt: "App" }],
        capture: async () => new Uint8Array()
      })
    ).not.toThrow();
  });

  it.skipIf(process.platform !== "linux")("explains a wrong path", async () => {
    const capture = async (path: string) =>
      materializeScreenshots(
        generate([plain], { terminalPath: path, ohMyZshPath: tmpdir() })
      );

    await expect(capture("/missing/ghostty")).rejects.toThrow(
      /screenshots\.terminalPath .* was not found/
    );
    await expect(capture(process.execPath)).rejects.toThrow(
      /has no oh-my-zsh\.sh/
    );
    expect(await leftovers()).toEqual([]);
  });
});

const terminalPath = process.env.GHOSTTY_PATH;
const ohMyZshPath = process.env.OH_MY_ZSH_PATH;
const browser =
  terminalPath && ohMyZshPath
    ? await chromium.launch().catch(() => undefined)
    : undefined;
afterAll(async () => browser?.close());

// Opens the real apps, so set GHOSTTY_PATH and OH_MY_ZSH_PATH to run it.
describe.skipIf(!browser)("built-in Zsh prompt", () => {
  it("shows every prompt color and follows a color change", async () => {
    const { assets } = await materializeScreenshots(
      generate([plain, theme("other", "#ff00ff")], {
        terminalPath,
        ohMyZshPath,
        timeout: 60_000
      })
    );
    expect(assets.map(({ path }) => path)).toEqual([
      "zsh-themes/screenshots/plain/prompt.png",
      "zsh-themes/screenshots/other/prompt.png"
    ]);

    const [first, second] = await Promise.all(
      assets.map(
        async ({ bytes }) => (await cardColors(browser!, bytes)).colors
      )
    );
    // The clean, changed and failed prompts are all in the image.
    expect(first).toEqual(expect.arrayContaining(Object.values(plain.colors!)));
    expect(second).toContain("#ff00ff");
    expect(second).not.toContain("#4895ef");
    expect(await leftovers()).toEqual([]);
  }, 120_000);

  it("stops the shell and removes its profile when time runs out", async () => {
    await expect(
      materializeScreenshots(
        generate([plain], { terminalPath, ohMyZshPath, timeout: 1200 })
      )
    ).rejects.toThrow(/timed out after 1200 ms/);
    expect(await leftovers()).toEqual([]);
  }, 30_000);
});
