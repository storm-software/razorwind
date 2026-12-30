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
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateShellShockTheme } from "../src/generate";
import type { ShellShockPalette, ShellShockPluginOptions } from "../src/types";

const plain = {
  name: "plain",
  primary: "#ff00aa",
  secondary: "#4895ef",
  muted: "#8d99ae",
  text: "#f1faee"
};

const generate = (
  themes: ShellShockPalette[],
  screenshots: ShellShockPluginOptions["screenshots"]
) =>
  generateShellShockTheme(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { mapTheme: () => themes, screenshots }
  );
// Other tests in this package use the same prefix, so compare with the start.
const folders = async () =>
  (await readdir(tmpdir())).filter(name =>
    /^razorwind-shell-shock-\w{6}$/.test(name)
  );
const before = new Set(await folders());
const leftovers = async () => {
  const added = (await folders()).filter(name => !before.has(name));
  const contents = await Promise.all(
    added.map(async name => readdir(join(tmpdir(), name)).catch(() => []))
  );

  return added.filter((_, index) => contents[index]!.includes("workspace"));
};

describe("Shell Shock screenshot setup", () => {
  it("needs both paths or a capture function", () => {
    expect(() =>
      generate([plain], { terminalPath: "/usr/bin/ghostty" })
    ).toThrow(/screenshots\.projectPath/);
    expect(() =>
      generate([plain], {
        examples: [{ id: "app", alt: "App" }],
        capture: async () => new Uint8Array()
      })
    ).not.toThrow();
  });

  it.skipIf(process.platform !== "linux")(
    "explains a wrong path and a broken install",
    async () => {
      const project = await mkdtemp(join(tmpdir(), "razorwind-project-"));
      const capture = async (terminalPath: string) =>
        materializeScreenshots(
          generate([plain], { terminalPath, projectPath: project })
        );
      try {
        await expect(capture("/missing/ghostty")).rejects.toThrow(
          /screenshots\.terminalPath .* was not found/
        );
        await expect(capture(process.execPath)).rejects.toThrow(
          /has no node_modules\/@shell-shock\/core/
        );
        for (const name of ["core", "preset-cli"]) {
          await mkdir(join(project, "node_modules", "@shell-shock", name), {
            recursive: true
          });
        }
        await expect(capture(process.execPath)).rejects.toThrow(
          /could not build the sample app\. .*Cannot find/
        );
        expect(await leftovers()).toEqual([]);
      } finally {
        await rm(project, { recursive: true });
      }
    }
  );
});

const terminalPath = process.env.GHOSTTY_PATH;
const projectPath = process.env.SHELL_SHOCK_PROJECT;
const browser =
  terminalPath && projectPath
    ? await chromium.launch().catch(() => undefined)
    : undefined;
afterAll(async () => browser?.close());

// Builds a real CLI, so set GHOSTTY_PATH and SHELL_SHOCK_PROJECT to run it.
describe.skipIf(!browser)("built-in Shell Shock help", () => {
  it.concurrent(
    "shows the theme colors and follows a change",
    async () => {
      const { assets } = await materializeScreenshots(
        generate([plain, { ...plain, name: "other", primary: "#00cc55" }], {
          terminalPath,
          projectPath
        })
      );
      expect(assets.map(({ path }) => path)).toEqual([
        "shell-shock/screenshots/plain/help.png",
        "shell-shock/screenshots/other/help.png"
      ]);

      const [first, second] = await Promise.all(
        assets.map(
          async ({ bytes }) => (await cardColors(browser!, bytes)).colors
        )
      );
      expect(first).toEqual(
        expect.arrayContaining(["#ff00aa", "#4895ef", "#8d99ae", "#f1faee"])
      );
      expect(second).toContain("#00cc55");
      expect(second).not.toContain("#ff00aa");
    },
    360_000
  );

  it.concurrent(
    "stops the build when time runs out",
    async () => {
      await expect(
        materializeScreenshots(
          generate([plain], { terminalPath, projectPath, timeout: 3000 })
        )
      ).rejects.toThrow(/timed out after 3000 ms/);
    },
    30_000
  );

  it("removes its temporary folders", async () => {
    expect(await leftovers()).toEqual([]);
  });
});
