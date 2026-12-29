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

import { definePlugin } from "@razorwind/core/plugin";
import { generateScalarTheme } from "./generate";
import type { ScalarPluginOptions } from "./types";

export type {
  ScreenshotCapture,
  ScreenshotCaptureContext,
  ScreenshotExample,
  ScreenshotOptions
} from "@razorwind/core";
export {
  flattenTokens,
  formatTokenValue,
  resolveTokenSets,
  type TokenSet
} from "@razorwind/core/utils";
export {
  generateScalarTheme,
  normalizeThemes,
  renderInstallMd,
  renderThemeCss
} from "./generate";
export type {
  GenerateScalarTheme,
  ScalarModeVariable,
  ScalarPluginOptions,
  ScalarRootVariable,
  ScalarTheme,
  ScalarVariables
} from "./types";

/**
 * Razorwind plugin that turns the extracted design system into
 * [Scalar](https://scalar.com) theme stylesheets (`--scalar-*` CSS variable
 * overrides) for API References and Scalar Docs.
 *
 * Provide {@link ScalarPluginOptions.mapTheme} to map the schema to one or
 * more Scalar themes.
 *
 * @see https://scalar.com/products/api-references/themes
 *
 * @example
 * ```ts
 * import { defineConfig } from "@razorwind/core";
 * import scalar, { flattenTokens, resolveTokenSets } from "@razorwind/scalar";
 *
 * export default defineConfig({
 *   plugins: [
 *     scalar({
 *       mapTheme: schema => {
 *         const [light, dark] = ["light", "dark"].map(id => {
 *           const set = resolveTokenSets(schema.tokens).find(s => s.id === id);
 *           const flat = flattenTokens(set?.tokens ?? {});
 *           const color = (path: string) =>
 *             flat.find(t => t.path === path)?.cssValue;
 *
 *           return {
 *             "color-1": color("color.fg"),
 *             "color-accent": color("color.primary"),
 *             "background-1": color("color.bg"),
 *             "border-color": color("color.border")
 *           };
 *         });
 *
 *         return {
 *           name: "my-theme",
 *           root: {
 *             font: Object.values(schema.fonts).find(f => f.role === "sans")
 *               ?.family
 *           },
 *           light,
 *           dark
 *         };
 *       }
 *     })
 *   ]
 * });
 * ```
 */
export default definePlugin((options?: ScalarPluginOptions) => ({
  name: "scalar",
  generate: async spec => {
    if (!options) {
      throw new Error("@razorwind/scalar requires options: { mapTheme }");
    }
    return generateScalarTheme(spec, options);
  }
}));
