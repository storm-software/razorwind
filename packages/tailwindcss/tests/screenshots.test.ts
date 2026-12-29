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
import tailwindcss, { generateTailwindCss } from "../src/generate";
import { pickCardColor, tailwindScreenshots } from "../src/screenshots";
import type { TailwindGeneratePluginOptions } from "../src/types";
import { captureCard } from "./fixtures/capture-card";

const colors = (values: Record<string, string>): Tokens => ({
  color: {
    $type: "color",
    ...Object.fromEntries(
      Object.entries(values).map(([name, $value]) => [name, { $value }])
    )
  }
});
const generate = async (
  tokens: Schema["tokens"],
  options: TailwindGeneratePluginOptions = { screenshots: true },
  spec: Partial<Schema> = {}
) =>
  generateTailwindCss(
    { components: {}, icons: {}, fonts: {}, tokens, ...spec } as Schema,
    { cssPath: "src/app.css", ...options }
  );
const render = async (...args: Parameters<typeof generate>) => {
  const { assets } = await materializeScreenshots(await generate(...args));
  return Buffer.from(assets[0]!.bytes);
};
const captureCustom = async (primary: string) =>
  render(colors({ primary }), {
    screenshots: {
      examples: [{ id: "card", alt: "Card" }],
      capture: captureCard
    }
  });

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

/** Read the image size and the color of the card's left padding. */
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
      const pixel = (x: number, y: number) =>
        `#${[...context.getImageData(x, y, 1, 1).data.slice(0, 3)].map(value => value.toString(16).padStart(2, "0")).join("")}`;

      return {
        size: [canvas.width, canvas.height],
        page: pixel(4, 4),
        card: pixel(70, 100)
      };
    }, Buffer.from(bytes).toString("base64"));
  } finally {
    await page.close();
  }
}

it("matches the example in the screenshot guide", async () => {
  // Prettier drops semicolons from code in Markdown.
  const read = async (path: string) =>
    (await readFile(resolve(import.meta.dirname, path), "utf8")).replaceAll(
      /;$/gm,
      ""
    );
  const fixture = await read("fixtures/capture-card.ts");

  expect(await read("../../core/docs/guides/screenshots.md")).toContain(
    fixture.slice(fixture.indexOf("import type"))
  );
});

describe("card color", () => {
  const css = `@theme {
  --color-accent: #111111;
  --color-clear: transparent;
  --color-brand-500: oklch(0.5 0.1 200);
  --radius-lg: 4px;
}

@layer theme {
  .dark {
    --color-primary: #eeeeee;
  }
}`;

  it("prefers a main color, then the first usable one", () => {
    // `primary` only exists as a dark override, so no utility uses it.
    expect(pickCardColor(css)).toEqual({ name: "accent", value: "#111111" });
    expect(pickCardColor(css.replace("accent", "zinc")).name).toBe("zinc");
    expect(
      pickCardColor("@theme { --color-a: transparent; --color-b: red; }").name
    ).toBe("b");
  });

  it.each(["brand-500", "brand.500", "color.brand.500", "--color-brand-500"])(
    "accepts the override %s",
    color => {
      expect(pickCardColor(css, color).name).toBe("brand-500");
    }
  );

  it("fails while generating when the theme has no such color", async () => {
    await expect(
      generate({ radius: { lg: { $type: "dimension", $value: "4px" } } })
    ).rejects.toThrow(/found no color to show/);
    await expect(
      generate(colors({ accent: "#111111" }), {
        screenshots: { color: "primary" }
      })
    ).rejects.toThrow(/"primary" is not a color.*Use "accent"/);
  });

  it("is not needed with a custom capture or without screenshots", async () => {
    const tokens = { radius: { lg: { $type: "dimension", $value: "4px" } } };
    const text = (documents: Awaited<ReturnType<typeof generate>>) =>
      Object.entries(documents).map(([path, { chunks }]) => [path, chunks]);
    const disabled = await generate(tokens as Tokens, { screenshots: false });
    const custom = await generate(tokens as Tokens, {
      screenshots: { examples: ["card"], capture: captureCard }
    });

    expect(text(custom)).toEqual(text(disabled));
    expect((await materializeScreenshots(disabled)).assets).toEqual([]);
  });

  it("shares one provider per color", () => {
    expect(tailwindScreenshots()).toBe(tailwindScreenshots());
    expect(tailwindScreenshots("a")).not.toBe(tailwindScreenshots("b"));
  });
});

describe.skipIf(!browser)("built-in card", () => {
  it("shows the token color, repeatably", async () => {
    const image = await render(colors({ primary: "#0066cc" }));
    expect(await decode(image)).toEqual({
      size: [960, 296],
      page: "#ffffff",
      card: "#0066cc"
    });
    expect((await render(colors({ primary: "#0066cc" }))).equals(image)).toBe(
      true
    );
  }, 60_000);

  it("follows renamed, chosen, and referenced colors", async () => {
    const card = async (...args: Parameters<typeof generate>) =>
      (await decode(await render(...args))).card;

    expect(await card(colors({ sea: "#118833" }))).toBe("#118833");
    expect(
      await card(colors({ primary: "#0066cc", sea: "#118833" }), {
        screenshots: { color: "sea" }
      })
    ).toBe("#118833");
    expect(
      await card(colors({ blue: "#0066cc", primary: "{color.blue}" }))
    ).toBe("#0066cc");
  }, 60_000);

  it("works with a class prefix, no import, and web fonts", async () => {
    const tokens = colors({ primary: "#0066cc" });
    const card = async (...args: Parameters<typeof generate>) =>
      (await decode(await render(...args))).card;

    expect(await card(tokens, { prefix: "storm", screenshots: true })).toBe(
      "#0066cc"
    );
    expect(
      await card(tokens, { includeImport: false, screenshots: true })
    ).toBe("#0066cc");
    expect(
      await card(tokens, { screenshots: true }, {
        fonts: { sans: { name: "Inter", role: "sans", source: "google" } }
      } as unknown as Partial<Schema>)
    ).toBe("#0066cc");
  }, 60_000);

  it("reports a color the browser cannot use", async () => {
    await expect(
      render(colors({ primary: "var(--from-my-app)" }))
    ).rejects.toThrow(/did not apply --color-primary \(var\(--from-my-app\)\)/);
  }, 60_000);

  it("links one image per split theme, and links survive a move", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-tailwind-"));
    const publish = async (dark: string) => {
      const pending = await generatePluginDocuments(
        {
          components: {},
          icons: {},
          fonts: {},
          tokens: {
            dark: colors({ primary: dark }),
            light: colors({ primary: "#aaddff" })
          }
        } as Schema,
        {
          plugins: [tailwindcss({ cssPath: "src/app.css", screenshots: true })]
        } as unknown as Config
      );
      const { documents, assets } = await materializeScreenshots(pending, dir);
      await writeGeneratedDocuments(documents, dir, assets);
    };
    const linked = async (root: string, theme: string) => {
      const guide = join(dir, root, `INSTALL-${theme}.md`);
      const [, link] = /\]\((\.\/[^)]+\.png)\)/.exec(
        await readFile(guide, "utf8")
      )!;
      return readFile(resolve(dirname(guide), decodeURIComponent(link!)));
    };

    await publish("#0066cc");
    const [dark, light] = [
      await linked("src", "dark"),
      await linked("src", "light")
    ];
    expect((await decode(dark)).card).toBe("#0066cc");
    expect((await decode(light)).card).toBe("#aaddff");

    await publish("#663399");
    await rename(join(dir, "src"), join(dir, "moved"));
    expect((await decode(await linked("moved", "dark"))).card).toBe("#663399");
    expect((await linked("moved", "light")).equals(light)).toBe(true);
  }, 60_000);
});

describe.skipIf(!browser)("custom capture", () => {
  it("uses the generated theme and follows a color change", async () => {
    const blue = await captureCustom("#0066cc");
    expect((await captureCustom("#0066cc")).equals(blue)).toBe(true);
    expect((await captureCustom("#cc0066")).equals(blue)).toBe(false);
  }, 60_000);
});
