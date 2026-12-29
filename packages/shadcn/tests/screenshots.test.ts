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
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { generateRegistryJson } from "../src/generate";
import { captureButton } from "./fixtures/capture-button";

const capture = async (className: string) => {
  const { assets } = await materializeScreenshots(
    await generateRegistryJson(
      {
        tokens: {},
        icons: {},
        fonts: {},
        components: {
          button: {
            name: "button",
            title: "Button",
            type: "ui",
            files: [
              {
                path: "ui/preview-button.tsx",
                type: "ui",
                content: `import type { ComponentProps } from "react";
export function Button(props: ComponentProps<"button">) {
  return <button className="${className}" {...props} />;
}`
              }
            ]
          }
        }
      } as Schema,
      {
        configFile: "registry.json",
        screenshots: {
          examples: [{ id: "button", alt: "Button" }],
          capture: captureButton
        }
      }
    )
  );
  return Buffer.from(assets[0]!.bytes);
};

const browser = await chromium.launch().catch(() => undefined);
await browser?.close();

describe.skipIf(!browser)("rendered shadcn component", () => {
  it("renders the registry source and follows a style change", async () => {
    const base = "bg-primary text-primary-foreground px-4 py-2";
    const square = await capture(base);
    expect((await capture(base)).equals(square)).toBe(true);
    expect((await capture(`${base} rounded-full`)).equals(square)).toBe(false);
  }, 60_000);
});
