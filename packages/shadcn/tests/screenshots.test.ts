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
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateRegistryJson } from "../src/generate";
import type { ShadcnScreenshotOptions } from "../src/types";

const css = (primary: string) => `@import "tailwindcss";
:root { --primary: ${primary}; --primary-foreground: #ffffff; }
@theme inline {
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
}`;
const button = (className = "bg-primary text-primary-foreground px-4 py-2") => `
import type { ComponentProps } from "react";
export function Button(props: ComponentProps<"button">) {
  return <button className="${className}" {...props} />;
}`;

// Inside the package, so React resolves as it does in a real project.
let root: string;
beforeAll(async () => {
  root = await mkdtemp(resolve(import.meta.dirname, "..", ".preview-"));
  await writeFile(join(root, "package.json"), "{}");
});
afterAll(async () => rm(root, { recursive: true, force: true }));

const generate = async (
  content: string | undefined,
  screenshots: boolean | ShadcnScreenshotOptions,
  path = "ui/button.tsx",
  name = "button"
) =>
  generateRegistryJson(
    {
      tokens: {},
      icons: {},
      fonts: {},
      components: {
        [name]: { name, type: "ui", files: [{ path, type: "ui", content }] }
      }
    } as Schema,
    { configFile: "registry.json", screenshots },
    root
  );
const render = async (...args: Parameters<typeof generate>) => {
  const { assets } = await materializeScreenshots(await generate(...args));
  return { path: assets[0]!.path, bytes: Buffer.from(assets[0]!.bytes) };
};

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

describe("setup errors while generating", () => {
  it("asks for CSS, and names unknown components and missing files", async () => {
    await expect(generate(button(), true)).rejects.toThrow(
      /Set screenshots.css/
    );
    await expect(
      generate(button(), { css: css("red"), component: "badge" })
    ).rejects.toThrow(/no component "badge".*one of "button"/);
    await expect(generate(undefined, { css: css("red") })).rejects.toThrow(
      /cannot read the component source "ui\/button.tsx"/
    );
  });

  it("does not read a source outside the project", async () => {
    const outside = resolve(import.meta.dirname, "../src/index.ts");
    await symlink(outside, join(root, "linked.ts"));
    for (const path of ["../src/index.ts", "linked.ts"]) {
      await expect(
        generate(undefined, { css: css("red") }, path)
      ).rejects.toThrow(/outside the project directory/);
    }
  });

  it("does not check them for a custom capture", async () => {
    await expect(
      generate(undefined, {
        examples: [{ id: "a", alt: "A" }],
        capture: async () => new Uint8Array()
      })
    ).resolves.toBeDefined();
  });
});

describe.skipIf(!browser)("built-in shadcn component", () => {
  it("uses the supplied CSS and the component source", async () => {
    const blue = await render(button(), { css: css("#0066cc") });
    expect(blue.path).toBe("screenshots/registry/button.png");
    expect((await cardColors(browser!, blue.bytes)).colors).toContain(
      "#0066cc"
    );

    const green = await render(button(), { css: css("#118833") });
    const { colors } = await cardColors(browser!, green.bytes);
    expect(colors).toContain("#118833");
    expect(colors).not.toContain("#0066cc");

    const round = await render(
      button("bg-primary text-primary-foreground px-4 py-2 rounded-full"),
      { css: css("#0066cc") }
    );
    expect(round.bytes.equals(blue.bytes)).toBe(false);
  }, 60_000);

  it("renders another component from disk with the @/ alias", async () => {
    await mkdir(join(root, "src/lib"), { recursive: true });
    await mkdir(join(root, "src/ui"), { recursive: true });
    await writeFile(
      join(root, "src/lib/utils.ts"),
      `export const cn = (...names: string[]) => names.join(" ");`
    );
    await writeFile(
      join(root, "src/ui/status-badge.tsx"),
      `import { cn } from "@/lib/utils";
export const variants = {};
export const StatusBadge = (props: object) => <span className={cn("bg-primary", "p-2")} {...props} />;`
    );
    const badge = await render(
      undefined,
      { component: "status-badge", css: css("#0066cc") },
      "src/ui/status-badge.tsx",
      "status-badge"
    );
    expect(badge.path).toBe("screenshots/registry/status-badge.png");
    expect((await cardColors(browser!, badge.bytes)).colors).toContain(
      "#0066cc"
    );
  }, 60_000);

  it.each([
    ["a color class", `@import "tailwindcss";`, /"bg-primary", "text-primary-/],
    [
      "a color variable",
      `@import "tailwindcss"; @theme inline { --color-primary: var(--primary); --color-primary-foreground: #fff; }`,
      /does not define the colors for "bg-primary",/
    ],
    [
      "an import",
      `@import "tailwindcss"; @import "tw-animate-css";`,
      /does not support @import for "tw-animate-css"/
    ]
  ])(
    "reports CSS that is missing %s",
    async (_name, source, message) => {
      await expect(render(button(), { css: source })).rejects.toThrow(message);
    },
    60_000
  );

  it("reports a missing import and a component that throws", async () => {
    await expect(
      render(`import "@/lib/nope"; ${button()}`, { css: css("red") })
    ).rejects.toThrow(/"@\/lib\/nope" was not found/);
    await expect(
      render(`import "not-installed"; ${button()}`, { css: css("red") })
    ).rejects.toThrow(/not-installed/);
    await expect(
      render(
        `export function Button() { throw new Error("needs a provider"); }`,
        { css: css("red") }
      )
    ).rejects.toThrow(/needs a provider/);
  }, 60_000);
});
