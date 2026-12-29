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

// Callbacks passed to `page.evaluate` run in the browser.
/// <reference lib="dom" />

import { browserScreenshots, failOnPageError } from "@razorwind/core/utils";
import type * as MapLibre from "maplibre-gl";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { MapLibreStyle } from "./types";

const ZOOM = 8;
const VIEWPORT = { width: 640, height: 360 };

/**
 * Replace the data in each GeoJSON source with sample shapes.
 *
 * Every source gets its own column, so one source never covers another.
 */
export function withSampleData(style: MapLibreStyle): MapLibreStyle {
  const degrees = 360 / (512 * 2 ** ZOOM);
  const names = Object.keys(style.sources).filter(
    name => style.sources[name]!.type === "geojson"
  );
  const column = (VIEWPORT.width - 80) / names.length;

  const sources = { ...style.sources };
  for (const [index, name] of names.entries()) {
    const at = (x: number, y: number) => [
      (index * column + x * column - (VIEWPORT.width - 80) / 2) * degrees,
      y * degrees
    ];
    const feature = (type: string, coordinates: unknown) => ({
      type: "Feature",
      properties: { name: "Harbor" },
      geometry: { type, coordinates }
    });
    sources[name] = {
      ...style.sources[name],
      data: {
        type: "FeatureCollection",
        features: [
          feature("Polygon", [
            [
              at(0.1, -20),
              at(0.9, -40),
              at(0.8, 110),
              at(0.2, 120),
              at(0.1, -20)
            ]
          ]),
          // Straight, so a fill layer does not turn it into a shape.
          feature("LineString", [at(0.05, -90), at(0.95, -70)]),
          feature("Point", at(0.5, 40))
        ]
      }
    } as (typeof sources)[string];
  }

  return { ...style, sources };
}

/** Draws generated styles over sample shapes in headless Chromium. */
export const maplibreScreenshots = browserScreenshots({
  scenes: [{ id: "map", alt: "Map with sample shapes" }],
  packages: ["maplibre-gl", "playwright-core"],
  viewport: VIEWPORT,
  load: async () => {
    const { resolve } = createRequire(import.meta.url);
    const styles = resolve("maplibre-gl/dist/maplibre-gl.css");
    const { chromium } = await import("playwright-core");

    try {
      const [library, worker] = await Promise.all(
        ["maplibre-gl", "maplibre-gl-worker"].map(async name =>
          readFile(resolve(`maplibre-gl/dist/${name}.mjs`), "utf8")
        )
      );

      return { chromium, library, styles, worker };
    } catch {
      // MapLibre 5 ships one classic script that contains its worker.
      const script = resolve("maplibre-gl/dist/maplibre-gl.js");

      return { chromium, script, styles };
    }
  },
  render: async (page, { files, theme }, assets) => {
    const style = withSampleData(
      JSON.parse(files[0]!.content) as MapLibreStyle
    );

    await page.setContent(
      `<!doctype html><meta charset="utf-8"><style>body { margin: 0; } #map { height: 100vh; }</style><div id="map"></div>`
    );
    await page.addStyleTag({ path: assets.styles });
    if (assets.script) {
      await page.addScriptTag({ path: assets.script });
    } else {
      // A string, so bundlers do not rewrite the browser's `import()`.
      await page.evaluate(`(async () => {
        const url = code =>
          URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        const api = await import(url(${JSON.stringify(assets.library)}));
        api.setWorkerUrl(url(${JSON.stringify(assets.worker)}));
        globalThis.maplibregl = api;
      })()`);
    }

    const problem = await failOnPageError(page, async () =>
      page.evaluate(
        async ({ json, zoom }) => {
          const style = JSON.parse(json) as MapLibre.StyleSpecification;
          const api = (globalThis as unknown as { maplibregl: typeof MapLibre })
            .maplibregl;
          const map = new api.Map({
            container: "map",
            style,
            center: [0, 0],
            zoom,
            bearing: 0,
            pitch: 0,
            attributionControl: false,
            canvasContextAttributes: { preserveDrawingBuffer: true },
            fadeDuration: 0,
            interactive: false
          });
          await new Promise<void>((resolve, reject) => {
            map.once("idle", () => resolve());
            map.on("error", ({ error }) =>
              reject(
                new Error(
                  `MapLibre could not draw the style: ${error.message}. Captures run offline, so remote tiles, sprites and glyphs do not load. Set screenshots.capture to use them.`
                )
              )
            );
          });

          const drawn = new Set(
            map.queryRenderedFeatures().map(feature => feature.layer.id)
          );
          const backgrounds = style.layers.filter(
            layer =>
              layer.type === "background" && layer.layout?.visibility !== "none"
          );
          if (style.layers.length > backgrounds.length && drawn.size === 0) {
            return `None of its layers draw the sample shapes at zoom ${zoom}. Check their filters, zoom range and visibility, or set screenshots.capture.`;
          }
          if (drawn.size === 0 && backgrounds.length === 0) {
            return "The style has no visible layer.";
          }

          // The top-left corner never holds a sample shape.
          const paint = backgrounds.at(-1)?.paint as
            Record<string, unknown> | undefined;
          const wanted = paint?.["background-color"];
          if (
            typeof wanted !== "string" ||
            "background-opacity" in paint! ||
            "background-pattern" in paint!
          ) {
            return undefined;
          }
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d", {
            willReadFrequently: true
          })!;
          const pixel = () => [...context.getImageData(0, 0, 1, 1).data];
          context.fillStyle = wanted;
          context.fillRect(0, 0, 1, 1);
          const expected = pixel();
          context.clearRect(0, 0, 1, 1);
          context.drawImage(map.getCanvas(), 0, 0);
          const actual = pixel();

          return expected.every(
            (channel, index) => Math.abs(channel - actual[index]!) <= 3
          )
            ? undefined
            : `Its background is not ${wanted}.`;
        },
        { json: JSON.stringify(style), zoom: ZOOM }
      )
    );
    if (problem) {
      throw new Error(
        `Theme "${theme.displayName}" did not appear on the map. ${problem}`
      );
    }

    return page.screenshot({ animations: "disabled" });
  }
});
