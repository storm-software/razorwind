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
import { generateCursorRules } from "./generate";
import type { CursorRulesPluginOptions } from "./types";

export { generateCursorRules, renderRule } from "./generate";
export type { CursorRule, CursorRulesPluginOptions } from "./types";

/**
 * Razorwind plugin that writes Cursor project rules (`.cursor/rules/*.mdc`)
 * for the extracted tokens, components, icons, fonts and guidelines.
 *
 * @see https://docs.grok.com/build/agents-window/rules
 *
 * @example
 * ```ts
 * import { defineConfig } from "@razorwind/core";
 * import cursorRules from "@razorwind/cursor-rules";
 *
 * export default defineConfig({
 *   name: "acme",
 *   plugins: [cursorRules()]
 * });
 * ```
 */
export default definePlugin((options?: CursorRulesPluginOptions) => ({
  name: "cursor-rules",
  // One rule lists the values of every theme, instead of one file per theme.
  themeGeneration: "combined",
  generate: async (spec, config) =>
    generateCursorRules(spec, options, config.cwd)
}));
