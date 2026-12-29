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
import type { Component, Font, Icon, Schema } from "@razorwind/core/schema";
import type { BaseFlatToken, GuidelineEntry } from "@razorwind/core/utils";
import {
  createDocument,
  flattenTokens,
  groupGuidelines,
  isSharedThemeId,
  renderGuidelineBody,
  resolveSchemaIdentity,
  SHARED_THEME_ID,
  slugifyThemeName,
  titleCase
} from "@razorwind/core/utils";
import { isAbsolute, join, relative } from "node:path";
import type { CursorRule, CursorRulesPluginOptions } from "./types";

function oneLine(value: string): string {
  return value.replaceAll(/\s+/g, " ").trim();
}

function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true });
}

function code(values: readonly (string | number)[]): string {
  return values.map(value => `\`${value}\``).join(", ");
}

/** Render `- <label>: <details> — <description>` without the empty parts. */
function listItem(
  label: string,
  details: string,
  description?: string
): string {
  return [
    `- ${label}${details ? `: ${details}` : ""}`,
    description && oneLine(description)
  ]
    .filter(Boolean)
    .join(" — ");
}

/**
 * Serialize a rule as an `.mdc` document.
 *
 * `globs` is written as an unquoted, comma-separated list, which is the format
 * Cursor reads (it is not valid YAML when a pattern starts with `*`).
 */
export function renderRule(rule: CursorRule): string {
  const globs = oneLine([rule.globs ?? []].flat().join(", "));

  return [
    "---",
    `description: ${JSON.stringify(oneLine(rule.description))}`,
    ...(globs ? [`globs: ${globs}`] : []),
    `alwaysApply: ${rule.alwaysApply ?? false}`,
    "---",
    "",
    rule.content.trim(),
    ""
  ].join("\n");
}

function renderTokenValues(tokens: BaseFlatToken[], themes: string[]): string {
  const valueOf = (theme?: string) =>
    tokens.find(token => token.theme === theme)?.cssValue;
  const values = themes.flatMap(theme => {
    const value = valueOf(theme) ?? valueOf(SHARED_THEME_ID);

    return value === undefined ? [] : [{ theme, value }];
  });

  if (
    values.length === themes.length &&
    new Set(values.map(({ value }) => value)).size === 1
  ) {
    return code([values[0]!.value]);
  }

  return values.length > 0
    ? values.map(({ theme, value }) => `${theme} \`${value}\``).join(", ")
    : code([tokens[0]!.cssValue]);
}

/** One rule per top-level token group, keyed by the group. */
function tokenRules(spec: Schema, title: string): [string, CursorRule][] {
  const all = flattenTokens(spec.tokens, {
    shouldIncludeToken: token => token.skipDocs !== true
  });
  const themeIds = [...new Set(all.flatMap(token => token.theme ?? []))].filter(
    id => !isSharedThemeId(id)
  );
  // Variants (`darkHighContrast` next to `dark`) keep the token names and would
  // only multiply the values the agent has to read.
  const themes = themeIds.filter(
    id =>
      !themeIds.some(
        other =>
          id.startsWith(other) && /^[A-Z._-]/.test(id.slice(other.length))
      )
  );
  const tokens = all.filter(
    ({ theme }) => !theme || theme === SHARED_THEME_ID || themes.includes(theme)
  );

  // ponytail: a group over 500 tokens exceeds Cursor's recommended rule length,
  // split by the second path segment if that happens
  return [...Map.groupBy(tokens, token => token.path.split(".")[0]!)]
    .toSorted(([a], [b]) => byName(a, b))
    .map(([group, grouped]) => {
      const label = titleCase(group);
      const items = [...Map.groupBy(grouped, token => token.path)]
        .toSorted(([a], [b]) => byName(a, b))
        .map(([path, variants]) =>
          listItem(
            `\`${path}\``,
            renderTokenValues(variants, themes),
            variants.find(token => token.description)?.description
          )
        );

      return [
        `tokens-${slugifyThemeName(group)}`,
        {
          description: `${title} ${label.toLowerCase()} design tokens. Use when choosing, changing or reviewing ${label.toLowerCase()} values in UI code or styles.`,
          content: [
            `# ${title} ${label} Tokens`,
            "Use these tokens instead of hard-coded values. Do not invent tokens that are not listed.",
            items.join("\n")
          ].join("\n\n")
        }
      ];
    });
}

function renderComponent(component: Component, cwd: string): string {
  // The agent opens files on demand, so point at the source and the examples.
  const paths = [
    ...(component.files?.slice(0, 1) ?? []),
    ...(component.usage ?? [])
  ].map(({ path }) =>
    (isAbsolute(path) ? relative(cwd, path) : path).replaceAll("\\", "/")
  );

  // Only the first sentence, as the rule lists every component of the category.
  const summary = /^.*?[.!?](?=\s|$)/.exec(
    oneLine(component.description ?? "")
  )?.[0];

  return listItem(
    `\`${component.name}\``,
    code(paths),
    summary ?? component.description
  );
}

/** One rule per category, and one for the components without a category. */
function componentRules(
  spec: Schema,
  title: string,
  cwd: string
): [string, CursorRule][] {
  // Grouped by slug, so "Data Display" and "data-display" share a rule.
  const groups = Map.groupBy(Object.values(spec.components), ({ category }) =>
    category ? slugifyThemeName(category) : ""
  );

  return [...groups]
    .toSorted(([a], [b]) => byName(a, b))
    .map(([slug, components]) => {
      const label = slug ? `${titleCase(slug)} ` : "";

      return [
        slug ? `components-${slug}` : "components",
        {
          description: `${title} ${label.toLowerCase()}components. Use when building or changing ${label.toLowerCase()}UI, before writing a new component.`,
          content: [
            `# ${title} ${label}Components`,
            "Use these components instead of writing a replacement. Open the listed files for props, variants and examples.",
            components
              .toSorted((a, b) => byName(a.name, b.name))
              .map(component => renderComponent(component, cwd))
              .join("\n")
          ].join("\n\n")
        }
      ];
    });
}

function renderIcons(icons: Icon[]): string {
  return [...Map.groupBy(icons, icon => icon.category ?? "")]
    .toSorted(([a], [b]) => byName(a, b))
    .map(([category, grouped]) =>
      listItem(
        category ? titleCase(category) : "Uncategorized",
        code(grouped.map(icon => icon.name).toSorted(byName))
      )
    )
    .join("\n");
}

function renderFont(font: Font): string {
  const details = [
    `family \`${font.family ?? font.title}\``,
    ...(font.role ? [`role \`${font.role}\``] : []),
    ...(font.fallbacks?.length ? [`fallbacks ${code(font.fallbacks)}`] : []),
    ...(font.source === "google" && font.weights?.length
      ? [`weights ${code(font.weights)}`]
      : [])
  ];

  return listItem(`\`${font.name}\``, details.join("; "), font.description);
}

/**
 * A guideline picks its own rule type with the `globs` and `alwaysApply`
 * front matter keys, which the guideline loader keeps in `data`.
 */
function guidelineRule(
  { guideline }: GuidelineEntry,
  title: string
): CursorRule {
  const { globs, alwaysApply } = guideline.data ?? {};

  return {
    description: `${title} guideline: ${guideline.title}. ${guideline.description ?? ""}`,
    globs:
      typeof globs === "string" || Array.isArray(globs) ? globs : undefined,
    alwaysApply: alwaysApply === true,
    content: `# ${guideline.title}\n\n${renderGuidelineBody(guideline, 1)}`
  };
}

/**
 * Generate Cursor project rules from a Razorwind schema. Parts of the schema
 * that are empty do not produce a rule.
 *
 * Files are written next to each other, as Cursor's Terminal UI does not read
 * `.mdc` files in sub-folders of `.cursor/rules`.
 */
export function generateCursorRules(
  spec: Schema,
  options: CursorRulesPluginOptions = {},
  cwd = process.cwd()
): GeneratorFunctionResult<Schema, CursorRulesPluginOptions> {
  const identity = resolveSchemaIdentity(spec);
  const title = identity.title ?? "Design System";
  const prefix = slugifyThemeName(
    options.prefix ?? identity.name?.split("/").at(-1) ?? "design-system"
  );
  const icons = Object.values(spec.icons);
  const fonts = Object.values(spec.fonts);

  const rules = [
    ...tokenRules(spec, title),
    ...componentRules(spec, title, cwd)
  ];
  if (icons.length > 0) {
    rules.push([
      "icons",
      {
        description: `${title} icon names. Use when adding or changing an icon.`,
        content: [
          `# ${title} Icons`,
          "Use only these icon names. Do not invent icons that are not listed.",
          renderIcons(icons)
        ].join("\n\n")
      }
    ]);
  }
  if (fonts.length > 0) {
    rules.push([
      "fonts",
      {
        description: `${title} fonts. Use when setting a font family or other typography.`,
        content: [
          `# ${title} Fonts`,
          "Use only these font families, in their documented roles.",
          fonts
            .toSorted((a, b) => byName(a.name, b.name))
            .map(renderFont)
            .join("\n")
        ].join("\n\n")
      }
    ]);
  }
  for (const entry of groupGuidelines(spec.guidelines).flatMap(
    group => group.guidelines
  )) {
    rules.push([
      ["guidelines", ...entry.path.split("/").map(slugifyThemeName)].join("-"),
      guidelineRule(entry, title)
    ]);
  }

  const documents: GeneratorFunctionResult<Schema, CursorRulesPluginOptions> =
    {};
  for (const [name, rule] of rules) {
    const path = join(
      options.outputPath ?? ".cursor/rules",
      `${prefix}-${name}.mdc`
    );
    if (documents[path]) {
      throw new Error(
        `@razorwind/cursor-rules cannot write two rules to "${path}"`
      );
    }
    documents[path] = createDocument<Schema, CursorRulesPluginOptions>(
      path,
      renderRule(rule),
      { name: "razorwind-cursor-rules" },
      undefined,
      "markdown"
    );
  }

  return documents;
}
