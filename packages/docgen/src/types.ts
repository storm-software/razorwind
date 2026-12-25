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

import type { TokenType } from "@power-plant/dtcg-schema";
import type { GuidelinePreview } from "@razorwind/core/utils";

/**
 * Options for the Razorwind MDX documentation extract plugin.
 */
export interface DocgenExtractPluginOptions {}

/**
 * Options for the Razorwind MDX documentation generator.
 */
export interface DocgenGeneratePluginOptions {
  /** Absolute HTTP(S) base URL for generated local font asset references (`{url}/{font.name}/{filename}`). */
  fontAssetsUrl?: string;

  /**
   * Directory (relative to the execution cwd) where generated docs are written.
   *
   * @defaultValue `"docs/design-system"`
   */
  outputPath?: string;

  /**
   * Title used on the generated documentation index page.
   *
   * @defaultValue `"Design System"`
   */
  title?: string;

  /**
   * CSS custom-property prefix used when emitting `var(--…)` references.
   *
   * @defaultValue initials derived from the extracted spec name
   */
  cssVarPrefix?: string;

  /**
   * Restrict generated docs to these DTCG `$type` values.
   * When omitted, all supported types are included.
   */
  includeTypes?: TokenType[];

  /**
   * Skip generating component documentation pages.
   *
   * @defaultValue `false`
   */
  skipRegistry?: boolean;

  /**
   * Skip generating icon documentation pages.
   *
   * @defaultValue `false`
   */
  skipIcons?: boolean;

  /**
   * Skip generating font documentation pages.
   *
   * @defaultValue `false`
   */
  skipFonts?: boolean;

  /**
   * Skip generating guideline documentation pages.
   *
   * @defaultValue `false`
   */
  skipGuidelines?: boolean;

  /**
   * The component to show the `Prefer` / `Avoid` content of MDX guidelines in.
   * It receives `theme="success"` or `theme="danger"`, and `padding={0}` when
   * the content is a single `<img />`. When omitted, the content is not wrapped.
   *
   * @example
   * ```ts
   * {
   *   component: "DesignGuideline.Preview",
   *   import: 'import { DesignGuideline } from "@acme/design-guideline";'
   * }
   * ```
   */
  guidelinePreview?: GuidelinePreview;

  /**
   * Override body for generated `INSTALL.md`. When omitted, doc site wiring
   * steps are generated for the output directory.
   */
  installGuide?: string;
}

/**
 * A flattened design token ready for documentation rendering.
 */
export interface FlatToken {
  /** Dot-separated token path (e.g. `color.primary`). */
  path: string;
  /** DTCG `$type`, when known. */
  type?: TokenType | string;
  /** Raw `$value` from the token document. */
  value: unknown;
  /** CSS-friendly string form of {@link value}. */
  cssValue: string;
  /** Stable CSS custom property name for this path. */
  cssVar: string;
  /** Optional DTCG `$description`. */
  description?: string;
  /** Theme / set id when tokens are a `Record<string, Tokens>`. */
  theme?: string;
  /** Theme declared on a color token or its ancestor group. */
  childTheme?: string;
  /** Group declared on a color token or its ancestor group. */
  childGroup?: string;
  /** True when a color token or its ancestor group is marked `semantic: true`. */
  semantic?: boolean;
}
