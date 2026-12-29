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
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateVsceExtension } from "../src/generate";
import { findThemeEntry } from "../src/screenshots";
import type { VscePluginOptions, VsCodeTheme } from "../src/types";

const theme = (
  name: string,
  type: "dark" | "light",
  background: string,
  keyword: string
): VsCodeTheme => ({
  name,
  type,
  colors: { "editor.background": background, "editor.foreground": "#808080" },
  tokenColors: [
    {
      scope: ["keyword", "storage"],
      settings: { foreground: keyword }
    }
  ]
});
const day = theme("day", "light", "#fdf6e3", "#d33682");
const night = theme("night", "dark", "#0d1b2a", "#ffb703");

const generate = (
  themes: VsCodeTheme[],
  screenshots: VscePluginOptions["screenshots"]
) =>
  generateVsceExtension(
    { components: {}, icons: {}, fonts: {}, tokens: {} } as unknown as Schema,
    { name: "acme", publisher: "acme", mapTheme: () => themes, screenshots }
  );
const leftovers = async () =>
  (await readdir(tmpdir())).filter(name => name.startsWith("razorwind-vsce-"));

describe("VS Code screenshot setup", () => {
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

  it("rejects a missing program and a launcher script", async () => {
    const folder = await mkdtemp(join(tmpdir(), "vsce-script-"));
    try {
      const script = join(folder, "code");
      await writeFile(script, "#!/bin/sh\nexit 1\n");
      await expect(
        materializeScreenshots(generate([day], { executablePath: script }))
      ).rejects.toThrow(/is a script/);
      await expect(
        materializeScreenshots(
          generate([day], { executablePath: join(folder, "missing") })
        )
      ).rejects.toThrow(/was not found/);
    } finally {
      await rm(folder, { recursive: true });
    }
  });

  it("matches the theme file to the manifest", () => {
    const manifest = (path: string) => ({
      path: "out/package.json",
      content: JSON.stringify({
        contributes: { themes: [{ label: "Day", path }] }
      })
    });
    const file = { path: "out/themes/day.json", content: "{}" };

    expect(findThemeEntry(file, manifest("./themes/day.json"))).toEqual({
      label: "Day",
      path: join("themes", "day.json")
    });
    expect(() => findThemeEntry(file, manifest("./themes/night.json"))).toThrow(
      /does not list/
    );
    expect(() => findThemeEntry(file, manifest("../../day.json"))).toThrow(
      /outside the extension/
    );
  });
});

const executablePath = process.env.VSCODE_PATH;
const browser = executablePath
  ? await chromium.launch().catch(() => undefined)
  : undefined;
afterAll(async () => browser?.close());

// Opens the real app, so set VSCODE_PATH to run it.
describe.skipIf(!executablePath || !browser)("built-in VS Code editor", () => {
  it("shows each theme and follows a color change", async () => {
    const capture = async (...themes: VsCodeTheme[]) => {
      const { assets } = await materializeScreenshots(
        generate(themes, { executablePath, timeout: 60_000 })
      );
      return assets.map(
        ({ path, bytes }) => [path, Buffer.from(bytes)] as const
      );
    };

    const first = await capture(day, night);
    expect(first.map(([path]) => path)).toEqual([
      "vscode-extension/screenshots/day/editor.png",
      "vscode-extension/screenshots/night/editor.png"
    ]);
    expect((await cardColors(browser!, first[0]![1])).colors).toEqual(
      expect.arrayContaining(["#fdf6e3", "#d33682"])
    );
    expect((await cardColors(browser!, first[1]![1])).colors).toEqual(
      expect.arrayContaining(["#0d1b2a", "#ffb703"])
    );

    const [[, changed]] = (await capture(
      theme("night", "dark", "#2b0d2a", "#ffb703")
    )) as [[string, Buffer]];
    expect((await cardColors(browser!, changed)).colors).toContain("#2b0d2a");

    // Without a background to compare, the active theme file is checked.
    await expect(
      capture({ name: "plain", type: "dark", colors: {}, tokenColors: [] })
    ).resolves.toHaveLength(1);
    expect(await leftovers()).toEqual([]);
  }, 150_000);

  it("stops the app and removes its profile when time runs out", async () => {
    await expect(
      materializeScreenshots(generate([day], { executablePath, timeout: 1500 }))
    ).rejects.toThrow(/timed out after 1500 ms/);
    expect(await leftovers()).toEqual([]);
  }, 30_000);
});
