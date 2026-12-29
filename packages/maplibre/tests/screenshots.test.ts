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
import { cardColors } from "../../core/tests/fixtures/decode-png";
import { generateMapLibreStyle } from "../src/generate";
import type { MapLibreStyle } from "../src/types";

const background = (name: string, color: string): MapLibreStyle => ({
  version: 8,
  name,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": color }
    }
  ]
});
const layered = (
  name: string,
  land: string,
  extra: Partial<MapLibreStyle> = {}
): MapLibreStyle => ({
  ...background(name, "#8ecae6"),
  sources: {
    // The data is replaced, so an unreachable address is fine.
    land: { type: "geojson", data: "https://example.com/land.geojson" },
    roads: {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] }
    }
  },
  ...extra,
  layers: [
    ...background(name, "#8ecae6").layers,
    {
      id: "land",
      type: "fill",
      source: "land",
      paint: { "fill-color": land, "fill-antialias": false }
    },
    {
      id: "roads",
      type: "line",
      source: "roads",
      paint: { "line-color": "#d33682", "line-width": 8 }
    },
    ...(extra.layers ?? [])
  ]
});

const capture = async (...styles: MapLibreStyle[]) => {
  const { assets } = await materializeScreenshots(
    generateMapLibreStyle(
      { components: {}, icons: {}, fonts: {}, tokens: {} } as Schema,
      { mapTheme: () => styles, screenshots: true }
    )
  );
  return assets.map(({ path, bytes }) => [path, Buffer.from(bytes)] as const);
};

const browser = await chromium.launch().catch(() => undefined);
afterAll(async () => browser?.close());

describe.skipIf(!browser)("built-in map", () => {
  it("shows a style with only a background", async () => {
    const [[path, image]] = (await capture(background("Sea", "#123456"))) as [
      [string, Buffer]
    ];
    expect(path).toBe("maplibre-styles/screenshots/sea/map.png");
    expect(await cardColors(browser!, image)).toEqual({
      corner: "#123456",
      colors: ["#123456"]
    });
  }, 60_000);

  it("shows every source and follows a color change", async () => {
    const day = layered("Day", "#fdf6e3");
    const first = await capture(day, layered("Night", "#2a9d8f"));
    const { corner, colors } = await cardColors(browser!, first[0]![1]);
    expect(corner).toBe("#8ecae6");
    expect(colors).toEqual(expect.arrayContaining(["#fdf6e3", "#d33682"]));

    const second = await capture(day, layered("Night", "#264653"));
    expect(second[0]![1].equals(first[0]![1])).toBe(true);
    expect((await cardColors(browser!, second[1]![1])).colors).toContain(
      "#264653"
    );
  }, 60_000);

  it("draws labels with a local font when glyphs do not load", async () => {
    const [[, image]] = (await capture(
      layered("Glyphs", "#fdf6e3", {
        glyphs: "https://example.com/{fontstack}/{range}.pbf",
        layers: [
          {
            id: "labels",
            type: "symbol",
            source: "land",
            layout: { "text-field": ["get", "name"], "text-size": 32 },
            paint: { "text-color": "#6a040f" }
          }
        ]
      })
    )) as [[string, Buffer]];
    expect((await cardColors(browser!, image)).colors).toContain("#6a040f");
  }, 60_000);

  it.each([
    [
      "remote tiles",
      layered("Remote", "#fdf6e3", {
        sources: {
          ...layered("Remote", "#fdf6e3").sources,
          tiles: { type: "vector", url: "https://example.com/tiles.json" }
        },
        layers: [
          {
            id: "water",
            type: "fill",
            source: "tiles",
            "source-layer": "water"
          }
        ]
      }),
      /could not draw the style.*offline/
    ],
    [
      "a missing sprite",
      layered("Sprite", "#fdf6e3", { sprite: "https://example.com/sprite" }),
      /could not draw the style.*offline/
    ],
    [
      "layers that draw nothing",
      {
        ...layered("Empty", "#fdf6e3"),
        layers: [
          {
            id: "land",
            type: "fill",
            source: "land",
            filter: ["==", ["get", "kind"], "park"]
          }
        ]
      } as MapLibreStyle,
      /None of its layers draw the sample shapes/
    ]
  ])(
    "reports %s",
    async (_name, style, message) => {
      await expect(capture(style)).rejects.toThrow(message);
    },
    60_000
  );
});
