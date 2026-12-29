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

/**
 * Documented Mermaid `themeVariables`. Unset variables are derived by Mermaid
 * from the ones you provide (e.g. `primaryBorderColor` from `primaryColor`).
 *
 * Mermaid's theming engine only recognizes **hex** colors, so any CSS color
 * here (`oklch(...)`, `hsl(...)`, `red`, …) is converted to sRGB hex on output.
 *
 * @see https://mermaid.ai/open-source/config/theming.html#theme-variables
 */
export interface MermaidBaseThemeVariables {
  /** Affects how derived colors are calculated. `true` for dark themes. */
  darkMode?: boolean;
  /** Used to calculate colors for items that are background colored or contrast with it. */
  background?: string;
  fontFamily?: string;
  fontSize?: string;
  /** Node background — most other colors derive from this. */
  primaryColor?: string;
  primaryTextColor?: string;
  primaryBorderColor?: string;
  secondaryColor?: string;
  secondaryTextColor?: string;
  secondaryBorderColor?: string;
  tertiaryColor?: string;
  tertiaryTextColor?: string;
  tertiaryBorderColor?: string;
  noteBkgColor?: string;
  noteTextColor?: string;
  noteBorderColor?: string;
  lineColor?: string;
  /** Text drawn over the background (edge labels, signals, Gantt title). */
  textColor?: string;
  /** Background of flowchart shapes, class boxes, sequence actors, etc. */
  mainBkg?: string;
  errorBkgColor?: string;
  errorTextColor?: string;

  // Flowchart
  nodeBorder?: string;
  clusterBkg?: string;
  clusterBorder?: string;
  defaultLinkColor?: string;
  titleColor?: string;
  edgeLabelBackground?: string;
  nodeTextColor?: string;

  // Sequence diagram
  actorBkg?: string;
  actorBorder?: string;
  actorTextColor?: string;
  actorLineColor?: string;
  signalColor?: string;
  signalTextColor?: string;
  labelBoxBkgColor?: string;
  labelBoxBorderColor?: string;
  labelTextColor?: string;
  loopTextColor?: string;
  activationBorderColor?: string;
  activationBkgColor?: string;
  sequenceNumberColor?: string;

  // Pie diagram (`pie1`–`pie12` typed below)
  pieTitleTextSize?: string;
  pieTitleTextColor?: string;
  pieSectionTextSize?: string;
  pieSectionTextColor?: string;
  pieLegendTextSize?: string;
  pieLegendTextColor?: string;
  pieStrokeColor?: string;
  pieStrokeWidth?: string;
  pieOuterStrokeWidth?: string;
  pieOuterStrokeColor?: string;
  pieOpacity?: string | number;

  // State diagram
  labelColor?: string;
  altBackground?: string;

  // Class diagram
  classText?: string;

  /** Any other variable Mermaid supports (Gantt, git graph, quadrant, …). */
  [variable: string]: string | number | boolean | undefined;
}

type PieIndex = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
type JourneyIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Mermaid `themeVariables`, including pie section (`pie1`–`pie12`) and user
 * journey section (`fillType0`–`fillType7`) fills.
 *
 * @see https://mermaid.ai/open-source/config/theming.html#theme-variables
 */
export type MermaidThemeVariables = MermaidBaseThemeVariables &
  Partial<Record<`pie${PieIndex}` | `fillType${JourneyIndex}`, string>>;

/**
 * A Mermaid theme. Rendered as `{ "theme": "base", "themeVariables": …,
 * "themeCSS": … }` — `base` is the only theme Mermaid lets you customize.
 *
 * @see https://mermaid.ai/open-source/config/theming.html
 */
export interface MermaidTheme {
  /** Stable theme id — used for the output file name. */
  name: string;
  /** Human-readable label for INSTALL.md. Defaults to a title-cased {@link name}. */
  displayName?: string;
  themeVariables: MermaidThemeVariables;
  /**
   * Extra CSS injected into each rendered diagram's `<style>`, for anything
   * `themeVariables` can't reach. Emitted as-is (no hex conversion).
   */
  themeCSS?: string;
}

/**
 * Map the extracted Razorwind schema (tokens, fonts, …) to one or more
 * Mermaid themes.
 *
 * Return a single theme, an array, or a record keyed by theme id.
 */
export type GenerateMermaidTheme = (
  schema: Schema
) => MermaidTheme | MermaidTheme[] | Record<string, MermaidTheme>;

/**
 * Options for the Razorwind Mermaid theme generator.
 *
 * @see https://mermaid.ai/open-source/config/theming.html
 */
export interface MermaidPluginOptions {
  /**
   * Directory (relative to the execution cwd) for generated theme files.
   *
   * @defaultValue `"mermaid-themes"`
   */
  outputPath?: string;

  /**
   * File name for each generated theme config. Pass a string for a fixed name
   * (e.g. `"theme.json"` when `splitThemes` already writes each theme to its
   * own folder), or a function to derive it per theme.
   *
   * @defaultValue `"<slugified theme name>.json"`
   */
  fileName?: string | ((theme: MermaidTheme, spec: Schema) => string);

  /**
   * Map the extracted schema to Mermaid theme(s).
   *
   * Required — without a mapping there is nothing to emit.
   */
  mapTheme: GenerateMermaidTheme;

  /**
   * Override body for generated `INSTALL.md`. When omitted, Mermaid setup
   * steps are generated from the mapped themes.
   */
  installGuide?: string;

  /**
   * Save PNG previews of each theme and show them in `INSTALL.md`.
   *
   * `true` captures the `flowchart` scene. Pass an object to select scenes (`flowchart`, `sequence`) or supply a `capture` function. The built-in renderer needs `mermaid` and `playwright-core`, and a Chromium installed by Playwright.
   *
   * @defaultValue `false`
   */
  screenshots?: boolean | ScreenshotOptions;
}
