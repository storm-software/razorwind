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
import { generateMermaidTheme } from "./generate";
import type { MermaidPluginOptions } from "./types";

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
  generateMermaidTheme,
  normalizeThemes,
  renderInstallMd,
  renderThemeJson,
  toHexColor
} from "./generate";
export type {
  GenerateMermaidTheme,
  MermaidBaseThemeVariables,
  MermaidPluginOptions,
  MermaidTheme,
  MermaidThemeVariables
} from "./types";

/**
 * Razorwind plugin that turns the extracted design system into Mermaid
 * theme configs (`{ "theme": "base", "themeVariables": … }`).
 *
 * Provide {@link MermaidPluginOptions.mapTheme} to map the schema to one or
 * more Mermaid themes. Colors are converted to the hex format Mermaid requires.
 *
 * @see https://mermaid.ai/open-source/config/theming.html
 *
 * @example
 * ```ts
 * import { defineConfig } from "@razorwind/core";
 * import mermaid, { flattenTokens } from "@razorwind/mermaid";
 *
 * export default defineConfig({
 *   plugins: [
 *     mermaid({
 *       mapTheme: schema => {
 *         const flat = flattenTokens(schema.tokens);
 *         const color = (path: string) =>
 *           flat.find(t => t.path === path)?.cssValue;
 *
 *         return {
 *           name: "my-theme",
 *           themeVariables: {
 *             darkMode: true,
 *             background: color("color.bg"),
 *             primaryColor: color("color.surface"),
 *             primaryTextColor: color("color.fg"),
 *             lineColor: color("color.muted")
 *           }
 *         };
 *       }
 *     })
 *   ]
 * });
 * ```
 */
export default definePlugin((options?: MermaidPluginOptions) => ({
  name: "mermaid",
  generate: async spec => {
    if (!options) {
      throw new Error("@razorwind/mermaid requires options: { mapTheme }");
    }
    return generateMermaidTheme(spec, options);
  }
}));
