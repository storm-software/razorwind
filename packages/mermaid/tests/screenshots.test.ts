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
import { afterAll, describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import { generateMermaidTheme } from "../src/generate";
import type { MermaidTheme } from "../src/types";

const spec = { components: {}, icons: {}, fonts: {}, tokens: {} } as Schema;
const themes: MermaidTheme[] = [
  {
    name: "night",
    themeVariables: {
      darkMode: true,
      background: "#0d1b2a",
      primaryColor: "#1b3a4b",
      primaryTextColor: "#e0e1dd",
      lineColor: "#ffb703"
    }
  },
  {
    name: "day",
    themeVariables: {
      background: "#fdf6e3",
      primaryColor: "#eee8d5",
      primaryTextColor: "#073642",
      lineColor: "#d33682"
    }
  }
];

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

const capture = async (mapped: MermaidTheme[]) =>
  materializeScreenshots(
    generateMermaidTheme(spec, {
      mapTheme: () => mapped,
      screenshots: {
        examples: [
          { id: "flowchart", alt: "Flowchart" },
          { id: "sequence", alt: "Sequence diagram" }
        ]
      }
    })
  );

describe.skipIf(!browser)("built-in mermaid renderer", () => {
  it("draws each theme, repeatably, and follows a color change", async () => {
    const first = await capture(themes);
    expect(first.assets.map(asset => asset.path)).toEqual([
      "mermaid-themes/screenshots/night/flowchart.png",
      "mermaid-themes/screenshots/night/sequence.png",
      "mermaid-themes/screenshots/day/flowchart.png",
      "mermaid-themes/screenshots/day/sequence.png"
    ]);

    const second = await capture([
      {
        ...themes[0]!,
        themeVariables: {
          ...themes[0]!.themeVariables,
          primaryColor: "#5b1a4b"
        }
      },
      themes[1]!
    ]);
    expect(
      first.assets.map(({ bytes }, index) =>
        Buffer.from(bytes).equals(second.assets[index]!.bytes)
      )
    ).toEqual([false, false, true, true]);
  }, 60_000);

  it("rejects a theme that has no effect", async () => {
    await expect(
      capture([{ name: "empty", themeVariables: {} }])
    ).rejects.toThrow(/did not change the diagram/);
  }, 60_000);
});
