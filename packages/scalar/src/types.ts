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

import type { ScreenshotOptions } from "@razorwind/core";
import type { Schema } from "@razorwind/core/schema";

type ScalarHue = "green" | "red" | "yellow" | "blue" | "orange" | "purple";

/**
 * Documented Scalar color variables, set per mode on `.light-mode` /
 * `.dark-mode`. Keys omit the `--scalar-` prefix (`"color-1"` →
 * `--scalar-color-1`).
 *
 * @see https://scalar.com/products/api-references/themes
 * @see https://github.com/scalar/scalar/blob/main/packages/themes/src/presets/custom-theme-starter.css
 */
export type ScalarModeVariable =
  // Text
  | `color-${1 | 2 | 3}`
  | "color-accent"
  | "color-disabled"
  | "color-ghost"
  | `color-${ScalarHue}`
  | "color-query"
  | "color-alert"
  | "color-danger"
  | "link-color"
  | "link-color-hover"
  // Surfaces
  | `background-${1 | 2 | 3 | 4}`
  | "background-accent"
  | "background-alert"
  | "background-danger"
  | "border-color"
  | "scrollbar-color"
  | "scrollbar-color-active"
  | "backdrop-brightness"
  | `shadow-${1 | 2}`
  | "button-1"
  | "button-1-color"
  | "button-1-hover"
  | "tooltip-background"
  | "tooltip-color"
  // Sidebar
  | "sidebar-background-1"
  | `sidebar-color-${1 | 2}`
  | "sidebar-color-active"
  | "sidebar-border-color"
  | "sidebar-item-hover-background"
  | "sidebar-item-hover-color"
  | "sidebar-item-active-background"
  | "sidebar-search-background"
  | "sidebar-search-color"
  | "sidebar-search-border-color"
  // Syntax highlighting
  | `code-${
      | "keyword"
      | "string"
      | "number"
      | "function"
      | "builtin"
      | "type"
      | "parameter"
      | "property"
      | "comment"
      | "punctuation"
      | "addition"
      | "deletion"}`;

/**
 * Documented mode-independent Scalar variables, set on `:root, :host`
 * (typography, radius, layout sizes).
 *
 * @see https://github.com/scalar/scalar/blob/main/packages/themes/src/base/variables.css
 */
export type ScalarRootVariable =
  | "font"
  | "font-code"
  | "radius"
  | "radius-max"
  | "border-width"
  | "header-height"
  | "sidebar-width"
  | "toc-width"
  | "custom-header-height"
  | `heading-${1 | 2 | 3 | 4 | 5 | 6}`
  | "page-description"
  | "paragraph"
  | "small"
  | "mini"
  | "micro"
  | "bold"
  | "semibold"
  | "regular"
  | `font-size-${1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | `line-height-${1 | 2 | 3 | 4 | 5}`
  | "code-line-height"
  | "text-decoration"
  | "text-decoration-hover"
  | "link-font-weight";

/**
 * A block of Scalar CSS variables. Documented keys are typed; any other
 * `--scalar-*` variable can be set by its un-prefixed name, and keys that
 * already start with `--` are written verbatim. `undefined` values are
 * skipped, so lookups that miss can be passed straight through.
 */
export type ScalarVariables<TKey extends string> = Partial<
  Record<TKey, string | number>
> & { [variable: string]: string | number | undefined };

/**
 * A Scalar theme, rendered as a CSS file of `--scalar-*` variable overrides.
 * Works for both API References (`customCss`) and Scalar Docs
 * (`siteConfig.theme: "./theme.css"`).
 *
 * @see https://scalar.com/products/api-references/themes
 * @see https://scalar.com/products/docs/configuration/themes
 */
export interface ScalarTheme {
  /** Stable theme id — used for the output file name. */
  name: string;
  /** Human-readable label for INSTALL.md. Defaults to a title-cased {@link name}. */
  displayName?: string;
  /** Mode-independent variables, written to `:root, :host`. */
  root?: ScalarVariables<ScalarRootVariable>;
  /** Light mode colors, written to `.light-mode`. */
  light?: ScalarVariables<ScalarModeVariable>;
  /** Dark mode colors, written to `.dark-mode`. */
  dark?: ScalarVariables<ScalarModeVariable>;
  /**
   * Extra CSS appended as-is, for anything variables can't reach (e.g.
   * `.scalar-sidebar-search-shortcut { display: none; }` or `@font-face`).
   */
  css?: string;
}

/**
 * Map the extracted Razorwind schema (tokens, fonts, …) to one or more
 * Scalar themes.
 *
 * Return a single theme, an array, or a record keyed by theme id.
 */
export type GenerateScalarTheme = (
  schema: Schema
) => ScalarTheme | ScalarTheme[] | Record<string, ScalarTheme>;

/**
 * Options for the Razorwind Scalar theme generator.
 *
 * @see https://scalar.com/products/api-references/themes
 */
export interface ScalarPluginOptions {
  /**
   * Directory (relative to the execution cwd) for generated theme files.
   *
   * @defaultValue `"scalar-themes"`
   */
  outputPath?: string;

  /**
   * File name for each generated theme stylesheet. Pass a string for a fixed
   * name (e.g. `"theme.css"` when `splitThemes` already writes each theme to
   * its own folder), or a function to derive it per theme.
   *
   * @defaultValue `"<slugified theme name>.css"`
   */
  fileName?: string | ((theme: ScalarTheme, spec: Schema) => string);

  /**
   * Map the extracted schema to Scalar theme(s).
   *
   * Required — without a mapping there is nothing to emit.
   */
  mapTheme: GenerateScalarTheme;

  /**
   * Override body for generated `INSTALL.md`. When omitted, Scalar setup
   * steps are generated from the mapped themes.
   */
  installGuide?: string;

  /**
   * Save PNG previews of each theme and show them in `INSTALL.md`.
   *
   * `true` captures the `reference` scene. Pass an object to select scenes (`reference`, `light`, `dark`) or supply a `capture` function. The built-in renderer needs `@scalar/api-reference` and `playwright-core`, and a Chromium installed by Playwright.
   *
   * @defaultValue `false`
   */
  screenshots?: boolean | ScreenshotOptions;
}
