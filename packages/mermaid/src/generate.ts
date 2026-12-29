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

import type { GeneratorFunctionResult } from "@power-plant/core";
import type { Schema } from "@razorwind/core/schema";
import {
  createDocument,
  isObject,
  requestScreenshots,
  resolveSchemaIdentity,
  slugifyThemeName,
  themeDisplayName
} from "@razorwind/core/utils";
import { joinPaths } from "@stryke/path/join";
import ColorImport from "colorjs.io";
import { mermaidScreenshots } from "./screenshots";
import type { MermaidPluginOptions, MermaidTheme } from "./types";

const PLUGIN_META = { name: "razorwind-mermaid" } as const;

// colorjs.io's CJS build only has `exports.default`; Node-style interop in our
// CJS output hands us that module object instead of the class.
const Color =
  (ColorImport as unknown as { default?: typeof ColorImport }).default ??
  ColorImport;

function isMermaidTheme(value: unknown): value is MermaidTheme {
  return (
    isObject(value) &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    isObject(value.themeVariables)
  );
}

/**
 * Normalize {@link MermaidPluginOptions.mapTheme} results into a theme list.
 */
export function normalizeThemes(
  result: MermaidTheme | MermaidTheme[] | Record<string, MermaidTheme>
): MermaidTheme[] {
  if (Array.isArray(result)) {
    return result.map((theme, index) => {
      if (!isMermaidTheme(theme)) {
        throw new TypeError(
          `@razorwind/mermaid mapTheme()[${index}] must be a MermaidTheme with name and themeVariables`
        );
      }
      return theme;
    });
  }

  if (isMermaidTheme(result)) {
    return [result];
  }

  if (!isObject(result)) {
    throw new TypeError(
      "@razorwind/mermaid mapTheme() must return a theme, theme array, or theme record"
    );
  }

  return Object.entries(result).map(([key, theme]) => {
    // Record keys fill a missing name, so check the rest of the shape first.
    const named = isObject(theme)
      ? { ...theme, name: theme.name || key }
      : theme;
    if (!isMermaidTheme(named)) {
      throw new TypeError(
        `@razorwind/mermaid mapTheme()["${key}"] must be a MermaidTheme with themeVariables`
      );
    }
    return named;
  });
}

/**
 * Serialize a theme as a Mermaid config object. Usable as-is with
 * `mermaid.initialize()`, diagram frontmatter `config:`, or `mmdc -c`.
 *
 * @see https://mermaid.ai/open-source/config/theming.html
 */
export function renderThemeJson(theme: MermaidTheme): string {
  return `${JSON.stringify(toMermaidConfig(theme), null, 2)}\n`;
}

/**
 * Convert a CSS color (`oklch()`, `hsl()`, `rgb()`, named, …) to sRGB hex —
 * the only color format Mermaid's theming engine reads. Out-of-gamut colors
 * are gamut-mapped. Non-color strings (font families, sizes) are returned
 * unchanged.
 */
export function toHexColor(value: string): string {
  try {
    return new Color(value)
      .to("srgb")
      .toString({ format: "hex", collapse: false });
  } catch {
    return value;
  }
}

function toMermaidConfig(theme: MermaidTheme) {
  return {
    theme: "base",
    themeVariables: Object.fromEntries(
      Object.entries(theme.themeVariables).map(([key, value]) => [
        key,
        typeof value === "string" ? toHexColor(value) : value
      ])
    ),
    themeCSS: theme.themeCSS
  };
}

function resolveThemeFileName(
  theme: MermaidTheme,
  spec: Schema,
  options: MermaidPluginOptions
): string {
  const fileName = (
    typeof options.fileName === "function"
      ? options.fileName(theme, spec)
      : options.fileName
  )?.trim();

  return (fileName || slugifyThemeName(theme.name)).replace(/\.json$/i, "");
}

/**
 * Build `INSTALL.md` describing how to load the generated theme files.
 */
export function renderInstallMd(options: {
  themes: Array<{ name: string; displayName: string; fileName: string }>;
  /** Design-system title from the schema. */
  title?: string;
  /** First theme, inlined in the frontmatter example. */
  primaryTheme: MermaidTheme;
}): string {
  const primary = options.themes[0]!;
  const heading =
    options.title ??
    (options.themes.length === 1 ? primary.displayName : "Mermaid Themes");

  const fileList = options.themes
    .map(theme => `- \`${theme.fileName}\` — ${theme.displayName}`)
    .join("\n");

  return `# Installing ${heading}

Generated by \`@razorwind/mermaid\`.

## Files

${fileList}

Each file is a Mermaid config (\`{ "theme": "base", "themeVariables": … }\`).

## Site-wide (JavaScript)

\`\`\`ts
import mermaid from "mermaid";
import config from "./${primary.fileName}";

mermaid.initialize({ startOnLoad: true, ...config });
\`\`\`

## Single diagram (frontmatter)

\`\`\`mermaid
---
config: ${JSON.stringify(toMermaidConfig(options.primaryTheme))}
---
flowchart LR
  A --> B
\`\`\`

## Mermaid CLI

\`\`\`sh
mmdc -i diagram.mmd -o diagram.svg -c ${primary.fileName}
\`\`\`
`;
}

/**
 * Generate Mermaid theme config files from a Razorwind schema.
 *
 * @see https://mermaid.ai/open-source/config/theming.html
 */
export function generateMermaidTheme(
  spec: Schema,
  options: MermaidPluginOptions
): GeneratorFunctionResult<Schema, MermaidPluginOptions> {
  if (!options.mapTheme) {
    throw new Error("@razorwind/mermaid requires options.mapTheme");
  }

  const outputPath = options.outputPath ?? "mermaid-themes";
  const themes = normalizeThemes(options.mapTheme(spec));
  if (themes.length === 0) {
    throw new Error("@razorwind/mermaid mapTheme() returned no themes");
  }

  const document = (file: string, content: string, language: string) =>
    createDocument<Schema, MermaidPluginOptions>(
      joinPaths(outputPath, file),
      content,
      PLUGIN_META,
      (_: string, theme: string) =>
        joinPaths(outputPath, slugifyThemeName(theme), file),
      language
    );

  const documents: GeneratorFunctionResult<Schema, MermaidPluginOptions> = {};
  const usedFileNames = new Set<string>();
  const themeMeta: Array<{
    name: string;
    displayName: string;
    fileName: string;
  }> = [];

  for (const theme of themes) {
    const baseName = resolveThemeFileName(theme, spec, options);
    let fileName = `${baseName}.json`;
    for (let suffix = 2; usedFileNames.has(fileName); suffix += 1) {
      fileName = `${baseName}-${suffix}.json`;
    }
    usedFileNames.add(fileName);

    documents[joinPaths(outputPath, fileName)] = document(
      fileName,
      renderThemeJson(theme),
      "json"
    );
    themeMeta.push({
      name: theme.name,
      displayName: themeDisplayName(theme),
      fileName
    });
  }

  documents[joinPaths(outputPath, "INSTALL.md")] = document(
    "INSTALL.md",
    options.installGuide ??
      renderInstallMd({
        themes: themeMeta,
        title: resolveSchemaIdentity(spec).title,
        primaryTheme: themes[0]!
      }),
    "markdown"
  );

  requestScreenshots(documents, {
    plugin: "mermaid",
    screenshots: options.screenshots,
    guide: joinPaths(outputPath, "INSTALL.md"),
    provider: mermaidScreenshots,
    themes: themeMeta.map(theme => ({
      displayName: theme.displayName,
      documents: [joinPaths(outputPath, theme.fileName)]
    }))
  });

  return documents;
}
