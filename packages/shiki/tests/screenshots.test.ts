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

import type { Schema, Tokens } from "@razorwind/core/schema";
import { mkdtemp, readFile, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { generatePluginDocuments } from "../../core/src/lib/generate";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { writeGeneratedDocuments } from "../../core/src/lib/write-documents";
import type { Config } from "../../core/src/types/config";
import shiki, { type ShikiPluginOptions, type ShikiTheme } from "../src/index";

const examples = [
  { id: "typescript", alt: "TypeScript with comments and strings" },
  { id: "json", alt: "JSON configuration" }
];

const themes = {
  dark: { bg: "#0d1b2a", fg: "#e0e1dd", muted: "#778da9", accent: "#ffb703" },
  light: { bg: "#fdf6e3", fg: "#073642", muted: "#93a1a1", accent: "#d33682" }
};
type Palette = typeof themes.dark;

function mapTheme(palettes: Record<string, Palette>) {
  return (spec: Schema): ShikiTheme => {
    const { bg, fg, muted, accent } = palettes[spec.theme!]!;
    return {
      name: "Ocean Theme",
      displayName: "Ocean",
      type: spec.theme as "dark" | "light",
      bg,
      fg,
      settings: [
        { scope: ["comment"], settings: { foreground: muted } },
        { scope: ["string"], settings: { foreground: accent } }
      ]
    };
  };
}

async function generate(
  palettes: Record<string, Palette>,
  options?: Partial<ShikiPluginOptions>
) {
  const token = (value: string): Tokens => ({
    color: { bg: { $type: "color", $value: value } }
  });
  const spec = {
    components: {},
    icons: {},
    fonts: {},
    tokens: { dark: token("#000000"), light: token("#ffffff") }
  } as Schema;

  return generatePluginDocuments(spec, {
    plugins: [
      shiki({
        mapTheme: mapTheme(palettes),
        fileName: "ocean",
        screenshots: { examples },
        ...options
      })
    ]
  } as unknown as Config);
}

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

/** Decode a PNG and list the colors it contains. */
async function decode(bytes: Uint8Array) {
  const page = await browser!.newPage();
  try {
    return await page.evaluate(async base64 => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const colors = new Set<string>();
      for (let index = 0; index < data.length; index += 4) {
        colors.add(
          `#${[...data.slice(index, index + 3)].map(value => value.toString(16).padStart(2, "0")).join("")}`
        );
      }
      return {
        width: canvas.width,
        corner: `#${[...data.slice(0, 3)].map(value => value.toString(16).padStart(2, "0")).join("")}`,
        colors: [...colors]
      };
    }, Buffer.from(bytes).toString("base64"));
  } finally {
    await page.close();
  }
}

describe("shiki screenshots option", () => {
  it("rejects unknown scenes and empty lists while generating", async () => {
    await expect(
      generate(themes, { screenshots: { examples: [] } })
    ).rejects.toThrow(/at least one example/);
    await expect(
      generate(themes, {
        screenshots: { examples: [{ id: "css", alt: "CSS" }] }
      })
    ).rejects.toThrow(/Use "typescript" or "json"/);
  });

  it("leaves guides without links until screenshots are materialized", async () => {
    const enabled = await generate(themes);
    const disabled = await generate(themes, { screenshots: false });
    const text = (documents: typeof enabled) =>
      Object.entries(documents).map(([path, document]) => [
        path,
        document.chunks
      ]);

    expect(text(enabled)).toEqual(text(disabled));
    expect((await materializeScreenshots(disabled)).assets).toEqual([]);
  });

  it("uses a custom capture without the built-in renderer", async () => {
    const files: string[] = [];
    await expect(
      materializeScreenshots(
        await generate(themes, {
          installGuide: "# Mine",
          screenshots: {
            examples: [{ id: "app", alt: "App" }],
            capture: async context => {
              files.push(context.files[0]!.path);
              throw new Error("stop");
            }
          }
        })
      )
    ).rejects.toThrow(/theme "Ocean", example "app": stop/);
    expect(files).toEqual(["shiki-themes/dark/ocean.json"]);
  });
});

describe.skipIf(!browser)("built-in shiki renderer", () => {
  it("writes four decodable images that show each generated theme", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-shiki-"));
    const { documents, assets } = await materializeScreenshots(
      await generate(themes),
      dir
    );
    await writeGeneratedDocuments(documents, dir, assets);
    // Links must survive moving the output tree.
    const out = join(dir, "moved");
    await rename(join(dir, "shiki-themes"), out);
    expect(assets).toHaveLength(4);

    for (const theme of ["dark", "light"] as const) {
      const guide = join(out, theme, "INSTALL.md");
      const links = [
        ...(await readFile(guide, "utf8")).matchAll(/!\[(.+)\]\((.+)\)/g)
      ].map(match => [match[1], match[2]] as [string, string]);
      expect(links).toEqual([
        [
          "Ocean — TypeScript with comments and strings",
          "./screenshots/ocean/typescript.png"
        ],
        ["Ocean — JSON configuration", "./screenshots/ocean/json.png"]
      ]);

      const palette = themes[theme];
      const [typescript, json] = await Promise.all(
        links.map(async ([, link]) =>
          decode(await readFile(resolve(dirname(guide), link)))
        )
      );
      for (const image of [typescript!, json!]) {
        expect(image.width).toBe(1440);
        expect(image.corner).toBe(palette.bg);
        expect(image.colors).toEqual(
          expect.arrayContaining([palette.bg, palette.fg, palette.accent])
        );
      }
      expect(typescript!.colors).toContain(palette.muted);
    }
  }, 60_000);

  it("is repeatable, and a color change only affects its own theme", async () => {
    const before = await materializeScreenshots(await generate(themes));
    const after = await materializeScreenshots(
      await generate({
        ...themes,
        dark: { ...themes.dark, bg: "#2b0d2a", accent: "#00ff88" }
      })
    );

    for (const [index, { path, bytes }] of before.assets.entries()) {
      const next = after.assets[index]!;
      expect(next.path).toBe(path);
      expect(Buffer.compare(next.bytes, bytes) === 0).toBe(
        path.includes("/light/")
      );
    }
    const image = await decode(after.assets[0]!.bytes);
    expect(image.corner).toBe("#2b0d2a");
    expect(image.colors).toContain("#00ff88");
    expect(image.colors).not.toContain(themes.dark.accent);
  }, 60_000);

  it("rejects a background that only resolves inside an app", async () => {
    await expect(
      materializeScreenshots(
        await generate({
          ...themes,
          dark: { ...themes.dark, bg: "var(--app-bg)" }
        })
      )
    ).rejects.toThrow(/did not apply its background \(var\(--app-bg\)\)/);
  }, 60_000);
});
