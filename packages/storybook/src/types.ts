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

import type { Tokens, TokenType } from "@power-plant/dtcg-schema";
import type { ScreenshotOptions } from "@razorwind/core";
import type { GuidelinePreview } from "@razorwind/core/utils";
import type { PartialKeys } from "@stryke/types/base";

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
  /** True when this color belongs to an ancestor group marked `palette: true`. */
  palette?: boolean;
  /** Semantic child-theme name from a token or ancestor `theme` property. */
  childTheme?: string;
  /** Color group name from a token or ancestor `group` property. */
  childGroup?: string;
  /** True when a color token or its ancestor group is marked `semantic: true`. */
  semantic?: boolean;
}

/**
 * Storybook theme variables passed to `create()` from `storybook/theming`.
 *
 * @see https://storybook.js.org/docs/configure/user-interface/theming
 */
export interface StorybookTheme {
  /** Required baseline palette (`light` or `dark`). */
  base: "light" | "dark";
  colorPrimary?: string;
  colorSecondary?: string;
  appBg?: string;
  appContentBg?: string;
  appHoverBg?: string;
  appPreviewBg?: string;
  appBorderColor?: string;
  appBorderRadius?: number;
  fontBase?: string;
  fontCode?: string;
  textColor?: string;
  textInverseColor?: string;
  textMutedColor?: string;
  barTextColor?: string;
  barHoverColor?: string;
  barSelectedColor?: string;
  barBg?: string;
  buttonBg?: string;
  buttonBorder?: string;
  booleanBg?: string;
  booleanSelectedBg?: string;
  inputBg?: string;
  inputBorder?: string;
  inputTextColor?: string;
  inputBorderRadius?: number;
  brandTitle?: string;
  brandUrl?: string;
  brandImage?: string;
  brandTarget?: string;
  gridCellSize?: number;
}

export type StorybookThemePartial = PartialKeys<StorybookTheme, "base">;

export type StorybookThemeResult =
  StorybookThemePartial | Record<string, StorybookThemePartial>;

/**
 * Map flattened design tokens to a Storybook theme object.
 *
 * @see https://storybook.js.org/docs/configure/user-interface/theming
 */
export type GenerateStorybookTheme = (
  tokens: Tokens | Record<string, Tokens>
) => StorybookThemeResult;

/**
 * Options for the Razorwind Storybook token docs generator.
 */
export interface StorybookPluginOptions {
  /** Absolute HTTP(S) base URL for generated local font asset references (`{url}/{font.name}/{filename}`). */
  fontAssetsUrl?: string;

  /**
   * Directory (relative to the execution cwd) where generated docs are written.
   *
   * @defaultValue `"storybook/tokens"`
   */
  outputPath?: string;

  /**
   * Storybook sidebar title prefix for generated MDX pages.
   *
   * @defaultValue `"Design Tokens"`
   */
  titlePrefix?: string;

  /**
   * CSS custom-property prefix used when emitting `var(--…)` references.
   *
   * @defaultValue initials derived from the extracted spec name
   */
  cssVarPrefix?: string;

  /**
   * Sample text rendered by the typography Typeset doc block.
   *
   * @defaultValue `"The quick brown fox jumps over the lazy dog"`
   */
  sampleText?: string;

  /**
   * Restrict generated docs to these DTCG `$type` values.
   * When omitted, all supported types are included.
   */
  includeTypes?: TokenType[];

  /**
   * Depth used when grouping color tokens into `ColorItem` entries.
   *
   * @defaultValue `2`
   */
  colorGroupBy?: number;

  /**
   * Map extracted token values to a Storybook UI theme.
   *
   * When provided, all mapped themes are written to a single
   * `{outputPath}/theme.ts`. One theme becomes `export default create({…})`;
   * multiple themes become a record keyed by theme name
   * (`{ light: create({…}), dark: create({…}) }`).
   *
   * DTCG aliases (`{color.base.1}`) and color objects in mapped values are
   * resolved to concrete CSS colors before emit.
   *
   * @see https://storybook.js.org/docs/configure/user-interface/theming
   */
  mapTheme?: GenerateStorybookTheme;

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
   * Override body for generated `INSTALL.md`. When omitted, Storybook wiring
   * steps are generated for the output directory.
   */
  installGuide?: string;

  /**
   * Save PNG previews of each theme and show them in `INSTALL.md`.
   *
   * `true` captures the `manager` scene. Pass an object to supply a `capture` function. The built-in renderer needs `storybook` 9 or later and `playwright-core`, and a Chromium installed by Playwright.
   *
   * @defaultValue `false`
   */
  screenshots?: boolean | ScreenshotOptions;
}
