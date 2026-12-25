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
import { resolveFontAssetUrl } from "@razorwind/core/lib/fonts";
import { definePlugin } from "@razorwind/core/plugin";
import type { Schema } from "@razorwind/core/schema";
import type {
  GuidelineEntry,
  GuidelineGroup,
  GuidelinePreview
} from "@razorwind/core/utils";
import {
  createDocument,
  cssVarPrefixFromName,
  escapeMdx,
  groupGuidelines,
  isObject,
  mergeOrder,
  renderGuidelineImports,
  renderGuidelineMdxBody,
  resolveSchemaIdentity,
  slugifyThemeName,
  titleCase
} from "@razorwind/core/utils";
import { joinPaths } from "@stryke/path";
import type { Dirent } from "node:fs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { renderInstallMd } from "./install";
import { flattenTokens } from "./lib/flatten";
import { escapeTableCell, toSlug } from "./lib/format";
import type { DocgenGeneratePluginOptions, FlatToken } from "./types";

function frontmatter(fields: Record<string, string>): string {
  const lines = Object.entries(fields).map(
    ([key, value]) => `${key}: ${JSON.stringify(value)}`
  );

  return `---\n${lines.join("\n")}\n---`;
}

/** Top-level path segment used to group tokens into pages. */
export function tokenGroup(token: FlatToken): string {
  return token.path.split(".")[0] || "tokens";
}

/**
 * Group flattened tokens by their top-level path segment.
 */
export function groupTokens(tokens: FlatToken[]): Map<string, FlatToken[]> {
  const groups = new Map<string, FlatToken[]>();

  for (const token of tokens) {
    const key = tokenGroup(token);
    const list = groups.get(key) ?? [];
    list.push(token);
    groups.set(key, list);
  }

  return groups;
}

function swatch(cssValue: string): string {
  return `<span style={{ display: "inline-block", width: "1.25em", height: "1.25em", borderRadius: "4px", verticalAlign: "middle", border: "1px solid rgba(128, 128, 128, 0.35)", background: ${JSON.stringify(cssValue)} }} />`;
}

/**
 * Render a markdown token table for a set of flattened tokens. When `rank` is
 * provided, rows follow it instead of being sorted by path.
 */
export function renderTokenTable(
  tokens: FlatToken[],
  rank?: Map<FlatToken, number>
): string {
  const hasTheme = tokens.some(token => token.theme);
  const hasDescription = tokens.some(token => token.description);
  const hasColor = tokens.some(token => token.type === "color");

  const headers = [
    ...(hasColor ? ["Preview"] : []),
    "Token",
    "Type",
    "Value",
    "CSS Variable",
    ...(hasTheme ? ["Theme"] : []),
    ...(hasDescription ? ["Description"] : [])
  ];

  const rows = tokens
    .toSorted(
      (a, b) =>
        (a.theme ?? "").localeCompare(b.theme ?? "") ||
        (rank
          ? (rank.get(a) ?? 0) - (rank.get(b) ?? 0)
          : a.path.localeCompare(b.path))
    )
    .map(token => {
      const cells = [
        ...(hasColor
          ? [token.type === "color" ? swatch(token.cssValue) : ""]
          : []),
        `\`${escapeTableCell(token.path)}\``,
        token.type ? `\`${escapeTableCell(String(token.type))}\`` : "—",
        `\`${escapeTableCell(token.cssValue)}\``,
        `\`${escapeTableCell(token.cssVar)}\``,
        ...(hasTheme ? [token.theme ? escapeTableCell(token.theme) : "—"] : []),
        ...(hasDescription
          ? [token.description ? escapeTableCell(token.description) : "—"]
          : [])
      ];

      return `| ${cells.join(" | ")} |`;
    });

  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows
  ].join("\n");
}

/**
 * Rank tokens so that names shared between swatches (one table per theme and
 * section) appear in the same relative order in every swatch. A token's name
 * is its path relative to the common path prefix of its swatch.
 */
function rankSwatchNames(
  tokens: FlatToken[],
  sectionOf: (token: FlatToken) => string | undefined
): Map<FlatToken, number> {
  const swatches = new Map<string, FlatToken[]>();
  for (const token of tokens) {
    const key = `${token.theme ?? ""}\0${sectionOf(token) ?? ""}`;
    swatches.set(key, [...(swatches.get(key) ?? []), token]);
  }

  const names = new Map<FlatToken, string>();
  for (const swatch of swatches.values()) {
    const paths = swatch.map(token => token.path.split("."));
    const max = Math.min(...paths.map(path => path.length)) - 1;
    let prefix = 0;
    while (
      prefix < max &&
      paths.every(path => path[prefix] === paths[0]?.[prefix])
    ) {
      prefix++;
    }
    swatch.forEach((token, index) =>
      names.set(token, paths[index]!.slice(prefix).join("."))
    );
  }

  const order = mergeOrder(
    [...swatches.values()].map(swatch => swatch.map(token => names.get(token)!))
  );

  return new Map(
    tokens.map(token => [token, order.get(names.get(token)!) ?? 0])
  );
}

/**
 * Render an MDX documentation page for a single token group.
 */
export function renderGroupMdx(
  group: string,
  tokens: FlatToken[],
  systemTitle = "design system"
): string {
  const title = titleCase(group);
  const themes = [
    ...new Set(tokens.map(token => token.theme).filter(Boolean))
  ] as string[];

  const sections: string[] = [
    frontmatter({
      title,
      description: `${title} design tokens for the ${systemTitle}.`
    }),
    `# ${title}`,
    `${tokens.length} token${tokens.length === 1 ? "" : "s"} in the \`${group}\` group.`
  ];

  // A color's own theme takes precedence over its group.
  const sectionOf = (token: FlatToken) => token.childTheme ?? token.childGroup;
  const rank =
    group === "color" ? rankSwatchNames(tokens, sectionOf) : undefined;

  const renderColorSections = (
    groupTokens: FlatToken[],
    headingLevel: number
  ) => {
    if (group !== "color" || !groupTokens.some(sectionOf)) {
      return [renderTokenTable(groupTokens, rank)];
    }

    const unsectioned = groupTokens.filter(token => !sectionOf(token));
    const colorSections = [
      ...new Set(groupTokens.map(sectionOf).filter(Boolean))
    ] as string[];

    return [
      ...(unsectioned.length ? [renderTokenTable(unsectioned, rank)] : []),
      ...colorSections
        .toSorted((a, b) => a.localeCompare(b))
        .flatMap(section => [
          `${"#".repeat(headingLevel)} ${escapeMdx(titleCase(section))}`,
          renderTokenTable(
            groupTokens.filter(token => sectionOf(token) === section),
            rank
          )
        ])
    ];
  };

  const isSemantic = (token: FlatToken) =>
    !!token.childTheme || token.semantic === true;

  const renderSections = (groupTokens: FlatToken[], headingLevel: number) => {
    if (group !== "color" || !groupTokens.some(isSemantic)) {
      return renderColorSections(groupTokens, headingLevel);
    }

    const other = groupTokens.filter(token => !isSemantic(token));

    return [
      ...(other.length ? renderColorSections(other, headingLevel) : []),
      `${"#".repeat(headingLevel)} Semantic colors`,
      ...renderColorSections(groupTokens.filter(isSemantic), headingLevel + 1)
    ];
  };

  if (themes.length > 1) {
    for (const theme of themes.toSorted((a, b) => a.localeCompare(b))) {
      const themed = tokens.filter(token => token.theme === theme);
      sections.push(`## ${titleCase(theme)}`, ...renderSections(themed, 3));
    }
  } else {
    sections.push(...renderSections(tokens, 2));
  }

  return `${sections.join("\n\n")}\n`;
}

/**
 * Render the documentation index page linking to every generated page.
 */
export function renderIndexMdx(input: {
  title: string;
  groups: Map<string, FlatToken[]>;
  hasComponents: boolean;
  componentPages?: { slug: string; title: string; count: number }[];
  iconCount?: number;
  fontCount?: number;
  guidelineCount?: number;
}): string {
  const {
    title,
    groups,
    hasComponents,
    componentPages = [],
    iconCount = 0,
    fontCount = 0,
    guidelineCount = 0
  } = input;

  const totalTokens = [...groups.values()].reduce(
    (sum, tokens) => sum + tokens.length,
    0
  );

  const links = [...groups.keys()]
    .toSorted((a, b) => a.localeCompare(b))
    .map(group => {
      const count = groups.get(group)?.length ?? 0;

      return `- [${titleCase(group)}](./tokens/${toSlug(group)}.mdx) — ${count} token${count === 1 ? "" : "s"}`;
    });

  const sections: string[] = [
    frontmatter({
      title,
      description: `Generated reference documentation for the ${title} design tokens, components, icons, and fonts.`
    }),
    `# ${title}`,
    `This documentation is generated from the design system specification. It covers ${totalTokens} design token${totalTokens === 1 ? "" : "s"} across ${groups.size} group${groups.size === 1 ? "" : "s"}.`,
    "## Design Tokens",
    links.length > 0 ? links.join("\n") : "_No design tokens found._"
  ];

  if (hasComponents || componentPages.length > 0) {
    const componentLinks = componentPages.map(
      page =>
        `- [${page.title}](./registry/${page.slug}.mdx) — ${page.count} item${page.count === 1 ? "" : "s"}`
    );

    sections.push(
      "## Components",
      componentLinks.length > 0
        ? componentLinks.join("\n")
        : "_No components found._"
    );
  }

  if (iconCount > 0) {
    sections.push(
      "## Icons",
      `- [Icons](./icons.mdx) — ${iconCount} icon${iconCount === 1 ? "" : "s"}`
    );
  }

  if (fontCount > 0) {
    sections.push(
      "## Fonts",
      `- [Fonts](./fonts.mdx) — ${fontCount} font${fontCount === 1 ? "" : "s"}`
    );
  }

  if (guidelineCount > 0) {
    sections.push(
      "## Guidelines",
      `- [Guidelines](./guidelines.mdx) — ${guidelineCount} guideline${guidelineCount === 1 ? "" : "s"}`
    );
  }

  return `${sections.join("\n\n")}\n`;
}

/** Component types that receive a dedicated documentation page. */
export const COMPONENT_TYPES = {
  ui: { slug: "ui", title: "UI Primitives" },
  component: { slug: "components", title: "Components" },
  page: { slug: "pages", title: "Pages" },
  block: { slug: "blocks", title: "Blocks" }
} as const;

/** @deprecated Use {@link COMPONENT_TYPES}. */
export const REGISTRY_ITEM_TYPES = {
  "registry:ui": COMPONENT_TYPES.ui,
  "registry:component": COMPONENT_TYPES.component,
  "registry:page": COMPONENT_TYPES.page,
  "registry:block": COMPONENT_TYPES.block
} as const;

export type ComponentDocType = keyof typeof COMPONENT_TYPES;
export type RegistryItemType = keyof typeof REGISTRY_ITEM_TYPES;

/** A documented component type together with its matching items. */
export interface RegistryItemPage {
  type: ComponentDocType;
  slug: string;
  title: string;
  items: Record<string, unknown>[];
}

function readString(
  item: Record<string, unknown>,
  key: string
): string | undefined {
  const value = item[key];

  return typeof value === "string" ? value : undefined;
}

function readStringArray(item: Record<string, unknown>, key: string): string[] {
  const value = item[key];

  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

type DependencyRecord = Record<string, string>;

interface WorkspaceManifest {
  packages?: string[];
  catalog?: DependencyRecord;
  catalogs?: Record<string, DependencyRecord>;
}

interface WorkspacePackage {
  name?: string;
  version?: string;
}

function yamlScalar(value: string): string {
  return value.trim().replace(/^(["'])(.*)\1$/, "$2");
}

function parseWorkspaceManifest(content: string): WorkspaceManifest {
  const manifest: WorkspaceManifest = {};
  let section: "catalog" | "catalogs" | "packages" | undefined;
  let catalogName: string | undefined;

  for (const rawLine of content.split("\n")) {
    const line = rawLine.replace(/\s+#.*$/, "");
    const trimmed = line.trim();
    const indent = line.length - line.trimStart().length;
    if (!trimmed) {
      continue;
    }

    if (indent === 0) {
      section =
        trimmed === "packages:"
          ? "packages"
          : trimmed === "catalog:"
            ? "catalog"
            : trimmed === "catalogs:"
              ? "catalogs"
              : undefined;
      catalogName = undefined;
      if (section === "packages") {
        manifest.packages ??= [];
      } else if (section === "catalog") {
        manifest.catalog ??= {};
      } else if (section === "catalogs") {
        manifest.catalogs ??= {};
      }
      continue;
    }

    if (section === "packages") {
      const packageMatch = /^-\s+(\S.*)$/.exec(trimmed);
      if (packageMatch?.[1]) {
        manifest.packages?.push(yamlScalar(packageMatch[1]));
      }
      continue;
    }

    const entryMatch = /^([^:]+):(?:\s+(\S.*)|\s*)$/.exec(trimmed);
    if (!entryMatch?.[1]) {
      continue;
    }

    const name = yamlScalar(entryMatch[1]);
    const value = yamlScalar(entryMatch[2] ?? "");
    if (section === "catalog" && value) {
      manifest.catalog![name] = value;
    } else if (section === "catalogs") {
      if (indent === 2 && !value) {
        catalogName = name;
        manifest.catalogs![catalogName] ??= {};
      } else if (indent >= 4 && catalogName && value) {
        manifest.catalogs![catalogName]![name] = value;
      }
    }
  }

  return manifest;
}

function globToRegExp(pattern: string): RegExp {
  let expression = "^";
  const normalized = pattern.replaceAll("\\", "/");

  for (let index = 0; index < normalized.length; index++) {
    const character = normalized[index] ?? "";
    if (character === "*") {
      if (normalized[index + 1] === "*") {
        expression += ".*";
        index++;
      } else {
        expression += "[^/]*";
      }
    } else if (character === "?") {
      expression += "[^/]";
    } else {
      expression += character.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
    }
  }

  return new RegExp(`${expression}$`);
}

function findWorkspacePackages(
  directory: string,
  patterns: RegExp[],
  workspaceRoot: string,
  versions: Map<string, string>
): void {
  let entries: Dirent<string>[];
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git") {
      continue;
    }

    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      findWorkspacePackages(path, patterns, workspaceRoot, versions);
      continue;
    }

    if (entry.name !== "package.json") {
      continue;
    }

    const packageDirectory = relative(workspaceRoot, dirname(path)).replaceAll(
      "\\",
      "/"
    );
    if (!patterns.some(pattern => pattern.test(packageDirectory))) {
      continue;
    }

    try {
      const packageJson = JSON.parse(
        readFileSync(path, "utf8")
      ) as WorkspacePackage;
      if (packageJson.name && packageJson.version) {
        versions.set(packageJson.name, packageJson.version);
      }
    } catch {
      // Ignore unreadable workspace manifests.
    }
  }
}

function resolveWorkspaceSpecifier(specifier: string, version: string): string {
  const range = specifier.slice("workspace:".length);

  if (range === "*") {
    return version;
  }

  if (range === "^" || range === "~") {
    return `${range}${version}`;
  }

  return range;
}

function findPnpmWorkspaceRoot(cwd: string): string | undefined {
  let directory = resolve(cwd);

  while (true) {
    if (existsSync(join(directory, "pnpm-workspace.yaml"))) {
      return directory;
    }

    const parent = dirname(directory);
    if (parent === directory) {
      return undefined;
    }

    directory = parent;
  }
}

function createDependencyVersionResolver(cwd: string) {
  const workspaceRoot = findPnpmWorkspaceRoot(cwd) ?? cwd;
  const workspaceFile = join(workspaceRoot, "pnpm-workspace.yaml");
  let manifest: WorkspaceManifest = {};

  if (existsSync(workspaceFile)) {
    try {
      manifest = parseWorkspaceManifest(readFileSync(workspaceFile, "utf8"));
    } catch {
      // The resolver below reports a dependency-specific error when needed.
    }
  }

  const workspaceVersions = new Map<string, string>();
  const patterns = manifest.packages?.filter(
    (pattern): pattern is string =>
      typeof pattern === "string" && !pattern.startsWith("!")
  );
  if (patterns?.length) {
    findWorkspacePackages(
      workspaceRoot,
      patterns.map(globToRegExp),
      workspaceRoot,
      workspaceVersions
    );
  }

  return (name: string, specifier: string): string => {
    if (specifier.startsWith("catalog:")) {
      const catalogName = specifier.slice("catalog:".length);
      const catalog = catalogName
        ? manifest.catalogs?.[catalogName]
        : manifest.catalog;
      const version = catalog?.[name];

      if (!version) {
        throw new Error(
          `Unable to resolve ${specifier} for ${name} from ${workspaceFile}.`
        );
      }

      return version;
    }

    if (specifier.startsWith("workspace:")) {
      const version = workspaceVersions.get(name);
      if (!version) {
        throw new Error(
          `Unable to resolve ${specifier} for workspace package ${name}.`
        );
      }

      return resolveWorkspaceSpecifier(specifier, version);
    }

    return specifier;
  };
}

function readDependencyEntries(
  item: Record<string, unknown>,
  key: string,
  resolveVersion: (name: string, specifier: string) => string
): string[] {
  const value = item[key];

  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === "string");
  }

  if (!isObject(value)) {
    return [];
  }

  return Object.entries(value).map(([name, version]) => {
    if (typeof version !== "string") {
      return name;
    }

    const resolved = resolveVersion(name, version);

    return resolved !== "*" ? `${name}@${resolved}` : name;
  });
}

function readCategories(item: Record<string, unknown>): string[] {
  const categories = readStringArray(item, "categories");
  if (categories.length > 0) {
    return categories;
  }

  const tags = readStringArray(item, "tags");
  const category = readString(item, "category");

  return [
    ...(category ? [category] : []),
    ...tags.filter(tag => tag !== category)
  ];
}

/**
 * Extract documented components from `schema.components`, grouped by type.
 *
 * Only `ui`, `component`, `page` and `block` items are documented — one page
 * per type.
 */
export function extractRegistryItems(components: unknown): RegistryItemPage[] {
  if (!isObject(components)) {
    return [];
  }

  const items = Object.values(components).filter(isObject);
  const pages: RegistryItemPage[] = [];

  for (const [type, meta] of Object.entries(COMPONENT_TYPES)) {
    const matching = items.filter(
      (item): item is Record<string, unknown> => item.type === type
    );

    if (matching.length > 0) {
      pages.push({
        type: type as ComponentDocType,
        slug: meta.slug,
        title: meta.title,
        items: matching
      });
    }
  }

  return pages;
}

function renderRegistryItemFiles(
  item: Record<string, unknown>,
  cwd: string
): string {
  const files = Array.isArray(item.files) ? item.files : [];
  const displayPath = (path: string) =>
    isAbsolute(path) ? relative(cwd, path).replaceAll("\\", "/") : path;

  const rows = files
    .map(file => {
      if (typeof file === "string") {
        return `| \`${escapeTableCell(displayPath(file))}\` | — | — |`;
      }

      if (!isObject(file)) {
        return undefined;
      }

      const path = readString(file, "path");
      if (!path) {
        return undefined;
      }

      const type = readString(file, "type");
      const target = readString(file, "target");

      return `| \`${escapeTableCell(displayPath(path))}\` | ${type ? `\`${escapeTableCell(type)}\`` : "—"} | ${target ? `\`${escapeTableCell(target)}\`` : "—"} |`;
    })
    .filter((row): row is string => row !== undefined);

  if (rows.length === 0) {
    return "";
  }

  return ["| Path | Type | Target |", "| --- | --- | --- |", ...rows].join(
    "\n"
  );
}

function languageFromPath(path: string): string {
  const extension = path.split(".").pop()?.toLowerCase();
  if (!extension) {
    return "tsx";
  }

  if (extension === "md") {
    return "markdown";
  }

  return extension;
}

function renderRegistryItemUsage(item: Record<string, unknown>): string {
  const usage = Array.isArray(item.usage) ? item.usage : [];

  const blocks = usage
    .map(entry => {
      if (!isObject(entry)) {
        return undefined;
      }

      const path = readString(entry, "path");
      const content = readString(entry, "content");
      if (!content) {
        return undefined;
      }

      const name =
        readString(entry, "name") ??
        (path
          ? (path
              .split("/")
              .pop()
              ?.replace(/\.[^.]+$/, "") ?? "example")
          : "example");
      const title = readString(entry, "title") ?? titleCase(name);
      const description = readString(entry, "description");
      const language =
        readString(entry, "language") ??
        (path ? languageFromPath(path) : "tsx");

      const sections = [`#### ${title}`];
      if (description) {
        sections.push(description);
      }
      sections.push(`\`\`\`${language}\n${content.trimEnd()}\n\`\`\``);

      return sections.join("\n\n");
    })
    .filter((block): block is string => block !== undefined);

  return blocks.join("\n\n");
}

/** Inline code safe inside a GFM table cell (MDX keeps `<` / `{` literal in code). */
function codeCell(value: string): string {
  const text = value.replaceAll("|", "\\|").replaceAll(/\s*\n\s*/g, " ");

  return text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
}

/**
 * Render a props table per `*Props` type from a component's or icon's
 * `properties`. Returns an empty string when there are none.
 */
export function renderProperties(item: Record<string, unknown>): string {
  if (!isObject(item.properties)) {
    return "";
  }

  const types = Object.entries(item.properties).filter(
    (entry): entry is [string, unknown[]] =>
      Array.isArray(entry[1]) && entry[1].length > 0
  );

  return types
    .map(([typeName, properties]) => {
      const rows = properties.filter(isObject).map(property => {
        const name = readString(property, "name") ?? "";
        const type = readString(property, "type");
        const defaultValue = readString(property, "default");
        const description = readString(property, "description");
        const deprecated = property.deprecated === true;
        const notes = [
          ...(deprecated ? ["**Deprecated.**"] : []),
          ...(description ? [escapeTableCell(description)] : [])
        ];

        const cells = [
          deprecated ? `~~${codeCell(name)}~~` : codeCell(name),
          type ? codeCell(type) : "—",
          defaultValue ? codeCell(defaultValue) : "—",
          property.required === true ? "Yes" : "No",
          notes.join(" ") || "—"
        ];

        return `| ${cells.join(" | ")} |`;
      });

      return [
        ...(types.length > 1 ? [`#### ${codeCell(typeName)}`] : []),
        "| Prop | Type | Default | Required | Description |",
        "| --- | --- | --- | --- | --- |",
        ...rows
      ].join("\n");
    })
    .join("\n\n");
}

function renderRegistryItem(
  item: Record<string, unknown>,
  resolveVersion: (name: string, specifier: string) => string,
  cwd: string
): string {
  const name = readString(item, "name") ?? "unknown";
  const title = readString(item, "title") ?? titleCase(name);
  const description = readString(item, "description");
  const author = readString(item, "author");
  const categories = readCategories(item);
  const dependencies = readDependencyEntries(
    item,
    "dependencies",
    resolveVersion
  );
  const registryDependencies = readDependencyEntries(
    item,
    "registryDependencies",
    resolveVersion
  );

  const sections: string[] = [`## ${title}`];

  if (description) {
    sections.push(description);
  }

  const meta = [
    `- **Name:** \`${name}\``,
    `- **Type:** \`${String(item.type)}\``,
    ...(author ? [`- **Author:** ${escapeTableCell(author)}`] : []),
    ...(categories.length > 0
      ? [
          `- **Categories:** ${categories.map(entry => `\`${entry}\``).join(", ")}`
        ]
      : [])
  ];
  sections.push(meta.join("\n"));

  if (dependencies.length > 0) {
    sections.push(
      "### Dependencies",
      dependencies.map(dep => `- \`${dep}\``).join("\n")
    );
  }

  if (registryDependencies.length > 0) {
    sections.push(
      "### Registry Dependencies",
      registryDependencies.map(dep => `- \`${dep}\``).join("\n")
    );
  }

  const files = renderRegistryItemFiles(item, cwd);
  if (files) {
    sections.push("### Files", files);
  }

  const properties = renderProperties(item);
  if (properties) {
    sections.push("### Props", properties);
  }

  const usage = renderRegistryItemUsage(item);
  if (usage) {
    sections.push("### Usage", usage);
  }

  return sections.join("\n\n");
}

/**
 * Extract documented icons from `schema.icons`.
 */
export function extractIcons(icons: unknown): Record<string, unknown>[] {
  if (!isObject(icons)) {
    return [];
  }

  return Object.values(icons)
    .filter(isObject)
    .toSorted((a, b) =>
      (readString(a, "name") ?? "").localeCompare(readString(b, "name") ?? "")
    );
}

function renderIconFiles(item: Record<string, unknown>): string {
  const files = Array.isArray(item.files) ? item.files : [];

  const rows = files
    .map(file => {
      if (typeof file === "string") {
        return `| \`${escapeTableCell(file)}\` | — | — | — |`;
      }

      if (!isObject(file)) {
        return undefined;
      }

      const path = readString(file, "path");
      if (!path) {
        return undefined;
      }

      const type = readString(file, "type");
      const theme = readString(file, "theme");
      const target = readString(file, "target");

      return `| \`${escapeTableCell(path)}\` | ${type ? `\`${escapeTableCell(type)}\`` : "—"} | ${theme ? `\`${escapeTableCell(theme)}\`` : "—"} | ${target ? `\`${escapeTableCell(target)}\`` : "—"} |`;
    })
    .filter((row): row is string => row !== undefined);

  if (rows.length === 0) {
    return "";
  }

  return [
    "| Path | Type | Theme | Target |",
    "| --- | --- | --- | --- |",
    ...rows
  ].join("\n");
}

function renderIconPreview(item: Record<string, unknown>): string {
  const files = Array.isArray(item.files) ? item.files : [];
  const svg = files.find(
    file =>
      isObject(file) &&
      readString(file, "type") === "svg" &&
      typeof file.content === "string"
  );

  if (!isObject(svg) || typeof svg.content !== "string") {
    return "";
  }

  return [
    "### Preview",
    `<div style={{ display: "inline-flex", width: "2rem", height: "2rem" }} dangerouslySetInnerHTML={{ __html: ${JSON.stringify(svg.content)} }} />`
  ].join("\n\n");
}

function renderIcon(item: Record<string, unknown>): string {
  const name = readString(item, "name") ?? "unknown";
  const title = readString(item, "title") ?? titleCase(name);
  const description = readString(item, "description");
  const category = readString(item, "category");
  const tags = readStringArray(item, "tags");
  const aliases = readStringArray(item, "aliases");

  const sections: string[] = [`## ${title}`];

  if (description) {
    sections.push(description);
  }

  const meta = [
    `- **Name:** \`${name}\``,
    ...(category ? [`- **Category:** \`${category}\``] : []),
    ...(tags.length > 0
      ? [`- **Tags:** ${tags.map(entry => `\`${entry}\``).join(", ")}`]
      : []),
    ...(aliases.length > 0
      ? [`- **Aliases:** ${aliases.map(entry => `\`${entry}\``).join(", ")}`]
      : [])
  ];
  sections.push(meta.join("\n"));

  const preview = renderIconPreview(item);
  if (preview) {
    sections.push(preview);
  }

  const files = renderIconFiles(item);
  if (files) {
    sections.push("### Files", files);
  }

  const properties = renderProperties(item);
  if (properties) {
    sections.push("### Props", properties);
  }

  return sections.join("\n\n");
}

/**
 * Render an MDX documentation page for all icons.
 */
export function renderIconsMdx(
  icons: Record<string, unknown>[],
  systemTitle = "design system"
): string {
  const sections: string[] = [
    frontmatter({
      title: "Icons",
      description: `Icons available in the ${systemTitle}.`
    }),
    `# Icons`,
    `${icons.length} icon${icons.length === 1 ? "" : "s"} in the design system.`
  ];

  for (const icon of icons) {
    sections.push(renderIcon(icon));
  }

  return `${sections.join("\n\n")}\n`;
}

/**
 * Extract documented fonts from `schema.fonts`.
 */
export function extractFonts(fonts: unknown): Record<string, unknown>[] {
  if (!isObject(fonts)) {
    return [];
  }

  return Object.values(fonts)
    .filter(isObject)
    .toSorted((a, b) =>
      (readString(a, "name") ?? "").localeCompare(readString(b, "name") ?? "")
    );
}

/** Sample text rendered in font specimen previews. */
export const FONT_SPECIMEN_TEXT = "The quick brown fox jumps over the lazy dog";

/** English letters and numbers rendered once in each font preview. */
export const FONT_CHARACTER_SET =
  "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 0123456789";

/** Font sizes (in px) rendered in font specimen previews. */
export const FONT_SPECIMEN_SIZES = [12, 14, 16, 20, 24, 32, 48, 64, 72];

/** Standard CSS font weights rendered for variable fonts and weight ranges. */
export const FONT_SPECIMEN_WEIGHTS = [
  100, 200, 300, 400, 500, 600, 700, 800, 900
];

/** Font size (in px) used for each row of the font weight specimen. */
export const FONT_WEIGHT_SPECIMEN_SIZE = 64;

/** Common names of the standard CSS font weights. */
export const FONT_WEIGHT_NAMES: Record<number, string> = {
  100: "Thin",
  200: "Extra Light",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "Semi Bold",
  700: "Bold",
  800: "Extra Bold",
  900: "Black"
};

const FONT_WEIGHT_KEYWORDS: Record<string, number> = {
  normal: 400,
  bold: 700
};

const FONT_SPECIMEN_LABEL_STYLE =
  '{ display: "block", fontSize: "12px", fontWeight: 400, lineHeight: 1.4, fontFamily: "system-ui, sans-serif", color: "rgba(128, 128, 128, 0.9)" }';

const GENERIC_FALLBACK_FROM_ROLE: Record<string, string> = {
  sans: "sans-serif",
  serif: "serif",
  mono: "monospace",
  code: "monospace",
  display: "sans-serif",
  heading: "sans-serif",
  body: "sans-serif"
};

function quoteFontFamily(family: string): string {
  const trimmed = family.trim();
  if (!trimmed) {
    return trimmed;
  }

  if (/^[a-z-]+$/i.test(trimmed) && !/\s/.test(trimmed)) {
    return trimmed;
  }

  return `"${trimmed.replaceAll('"', '\\"')}"`;
}

/**
 * Resolve the CSS `font-family` stack used for specimen previews.
 */
export function resolveFontStack(item: Record<string, unknown>): string {
  const family =
    readString(item, "family") ??
    readString(item, "title") ??
    readString(item, "name") ??
    "sans-serif";
  const parts = [quoteFontFamily(family)];

  for (const fallback of readStringArray(item, "fallbacks")) {
    const quoted = quoteFontFamily(fallback);
    if (quoted && !parts.includes(quoted)) {
      parts.push(quoted);
    }
  }

  const generic = GENERIC_FALLBACK_FROM_ROLE[readString(item, "role") ?? ""];
  if (generic && !parts.includes(generic)) {
    parts.push(generic);
  }

  return parts.filter(Boolean).join(", ");
}

/**
 * Slug used for a per-font documentation page.
 */
export function fontSlug(item: Record<string, unknown>): string {
  const name = readString(item, "name") ?? readString(item, "title") ?? "font";

  return toSlug(name) || "font";
}

function isFontWeight(value: number): boolean {
  return Number.isFinite(value) && value >= 1 && value <= 1000;
}

/**
 * Expand a weight range to its bounds plus every standard weight between them.
 */
function expandFontWeightRange(min: number, max: number): number[] {
  if (min === max) {
    return [min];
  }

  return [
    min,
    ...FONT_SPECIMEN_WEIGHTS.filter(weight => weight > min && weight < max),
    max
  ];
}

/**
 * Parse a declared font weight — a number, a numeric string, a `normal` /
 * `bold` keyword, or a variable range such as `100 900` (CSS) or `100..900`
 * (Google Fonts).
 */
function parseFontWeight(value: unknown): number[] {
  if (typeof value !== "number" && typeof value !== "string") {
    return [];
  }

  const raw = String(value).trim().toLowerCase();
  const keyword = FONT_WEIGHT_KEYWORDS[raw];
  if (keyword !== undefined) {
    return [keyword];
  }

  const bounds = raw.split(/\s*\.\.\s*|\s+/).map(Number);
  if (bounds.length > 2 || !bounds.every(isFontWeight)) {
    return [];
  }

  const min = Math.min(...bounds);
  const max = Math.max(...bounds);

  return expandFontWeightRange(min, max);
}

/**
 * Resolve the font weights previewed in the weight specimen.
 *
 * Weights are read from Google `weights` and from local `files` / `sources`.
 * Variable fonts preview every standard weight across their declared range
 * (`100`–`900` when none is declared), and fonts that declare no weights fall
 * back to the regular (`400`) weight.
 */
export function resolveFontWeights(item: Record<string, unknown>): number[] {
  const declared = [
    ...(Array.isArray(item.weights) ? item.weights : []),
    ...[item.files, item.sources].flatMap(entries =>
      Array.isArray(entries)
        ? entries.filter(isObject).map(entry => entry.weight)
        : []
    )
  ].flatMap(parseFontWeight);

  if (item.variable === true) {
    return declared.length > 0
      ? expandFontWeightRange(Math.min(...declared), Math.max(...declared))
      : [...FONT_SPECIMEN_WEIGHTS];
  }

  const weights = [...new Set(declared)].toSorted((a, b) => a - b);

  return weights.length > 0 ? weights : [400];
}

/**
 * Label a font weight with its common name, e.g. `700 · Bold`.
 */
export function fontWeightLabel(weight: number): string {
  const name = FONT_WEIGHT_NAMES[weight];

  return name ? `${weight} · ${name}` : String(weight);
}

/**
 * Render a specimen section previewing a font at a range of sizes and at each
 * of its font weights.
 */
export function renderFontSpecimen(
  item: Record<string, unknown>,
  sampleText = FONT_SPECIMEN_TEXT
): string {
  const stack = resolveFontStack(item);
  const characterSet = `<div style={{ fontFamily: ${JSON.stringify(stack)}, fontSize: "64px", lineHeight: 1.25, margin: "0 0 0.5em" }}>{${JSON.stringify(FONT_CHARACTER_SET)}}</div>`;
  const rows = FONT_SPECIMEN_SIZES.map(
    size =>
      `<div style={{ fontFamily: ${JSON.stringify(stack)}, fontSize: "${size}px", lineHeight: 1.45, margin: "0 0 0.4em" }}><span style={${FONT_SPECIMEN_LABEL_STYLE}}>${size}px</span>{${JSON.stringify(sampleText)}}</div>`
  );
  const weightRows = resolveFontWeights(item).map(
    weight =>
      `<div style={{ fontFamily: ${JSON.stringify(stack)}, fontSize: "${FONT_WEIGHT_SPECIMEN_SIZE}px", fontWeight: ${weight}, lineHeight: 1.45, margin: "0 0 0.4em" }}><span style={${FONT_SPECIMEN_LABEL_STYLE}}>${fontWeightLabel(weight)}</span>{${JSON.stringify(sampleText)}}</div>`
  );

  return [
    "### Character Set",
    characterSet,
    "",
    "### Sizes",
    ...rows,
    "",
    "### Weights",
    ...weightRows
  ].join("\n\n");
}

function renderFontFiles(
  item: Record<string, unknown>,
  fontAssetsUrl?: string
): string {
  const files = Array.isArray(item.files) ? item.files : [];

  const rows = files
    .map(file => {
      if (!isObject(file)) {
        return undefined;
      }

      const path = readString(file, "path");
      if (!path) {
        return undefined;
      }

      const format = readString(file, "format");
      const weight =
        typeof file.weight === "number" || typeof file.weight === "string"
          ? String(file.weight)
          : undefined;
      const style = readString(file, "style");

      const assetPath = fontAssetsUrl
        ? resolveFontAssetUrl(path, fontAssetsUrl, readString(item, "name"))
        : path;

      return `| \`${escapeTableCell(assetPath)}\` | ${format ? `\`${escapeTableCell(format)}\`` : "—"} | ${weight ? `\`${escapeTableCell(weight)}\`` : "—"} | ${style ? `\`${escapeTableCell(style)}\`` : "—"} |`;
    })
    .filter((row): row is string => row !== undefined);

  if (rows.length === 0) {
    return "";
  }

  return [
    "| Path | Format | Weight | Style |",
    "| --- | --- | --- | --- |",
    ...rows
  ].join("\n");
}

/**
 * Assign a unique page slug to each font, deduplicating collisions with a
 * numeric suffix.
 */
export function fontSlugs(
  fonts: Record<string, unknown>[]
): Map<Record<string, unknown>, string> {
  const seen = new Map<string, number>();
  const slugs = new Map<Record<string, unknown>, string>();

  for (const font of fonts) {
    const base = fontSlug(font);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.set(font, count === 0 ? base : `${base}-${count + 1}`);
  }

  return slugs;
}

function readWeights(item: Record<string, unknown>): string[] {
  const value = item.weights;

  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (entry): entry is string | number =>
        typeof entry === "string" || typeof entry === "number"
    )
    .map(String);
}

/**
 * Render the reusable MDX body for a font documentation page.
 */
export function renderFontBody(
  item: Record<string, unknown>,
  sampleText = FONT_SPECIMEN_TEXT,
  fontAssetsUrl?: string
): string {
  const name = readString(item, "name") ?? "unknown";
  const description = readString(item, "description");
  const source = readString(item, "source") ?? "local";
  const family = readString(item, "family");
  const role = readString(item, "role");
  const fallbacks = readStringArray(item, "fallbacks");
  const display = readString(item, "display");
  const category = readString(item, "category");
  const tags = readStringArray(item, "tags");
  const weights = readWeights(item);
  const styles = readStringArray(item, "styles");
  const subsets = readStringArray(item, "subsets");
  const variable = item.variable;

  const sections: string[] = [];

  if (description) {
    sections.push(description);
  }

  const meta = [
    `- **Name:** \`${name}\``,
    `- **Source:** \`${source}\``,
    `- **Family:** \`${escapeTableCell(resolveFontStack(item))}\``,
    ...(family ? [`- **Font family:** \`${escapeTableCell(family)}\``] : []),
    ...(role ? [`- **Role:** \`${role}\``] : []),
    ...(category ? [`- **Category:** \`${category}\``] : []),
    ...(display ? [`- **Display:** \`${display}\``] : []),
    ...(fallbacks.length > 0
      ? [
          `- **Fallbacks:** ${fallbacks.map(entry => `\`${escapeTableCell(entry)}\``).join(", ")}`
        ]
      : []),
    ...(source === "google" && weights.length > 0
      ? [`- **Weights:** ${weights.map(entry => `\`${entry}\``).join(", ")}`]
      : []),
    ...(source === "google" && styles.length > 0
      ? [`- **Styles:** ${styles.map(entry => `\`${entry}\``).join(", ")}`]
      : []),
    ...(source === "google" && subsets.length > 0
      ? [`- **Subsets:** ${subsets.map(entry => `\`${entry}\``).join(", ")}`]
      : []),
    ...(source === "google" && typeof variable === "boolean"
      ? [`- **Variable:** \`${String(variable)}\``]
      : []),
    ...(tags.length > 0
      ? [`- **Tags:** ${tags.map(entry => `\`${entry}\``).join(", ")}`]
      : [])
  ];
  sections.push(meta.join("\n"));

  sections.push(renderFontSpecimen(item, sampleText));

  if (source === "local") {
    const files = renderFontFiles(item, fontAssetsUrl);
    if (files) {
      sections.push("### Files", files);
    }
  }

  return sections.join("\n\n");
}

/**
 * Render a dedicated MDX documentation page for a single font, including a
 * specimen that previews the face at a range of sizes and weights.
 */
export function renderFontMdx(
  font: Record<string, unknown>,
  systemTitle = "design system",
  fontAssetsUrl?: string
): string {
  const name = readString(font, "name") ?? "unknown";
  const title = readString(font, "title") ?? titleCase(name);

  return [
    frontmatter({
      title,
      description: `${title} font specimen and file reference for the ${systemTitle}.`
    }),
    `# ${title}`,
    renderFontBody(font, FONT_SPECIMEN_TEXT, fontAssetsUrl)
  ].join("\n\n");
}

/**
 * Render the fonts index page linking to each per-font documentation page.
 */
export function renderFontsMdx(
  fonts: Record<string, unknown>[],
  systemTitle = "design system"
): string {
  const slugs = fontSlugs(fonts);
  const sections: string[] = [
    frontmatter({
      title: "Fonts",
      description: `Fonts available in the ${systemTitle}.`
    }),
    `# Fonts`,
    `The following ${fonts.length} font${fonts.length === 1 ? "" : "s"} in the design system:`
  ];

  const links = fonts.map(font => {
    const name = readString(font, "name") ?? "unknown";
    const title = readString(font, "title") ?? titleCase(name);
    const slug = slugs.get(font) ?? fontSlug(font);
    const family = readString(font, "family") ?? title;

    return `- [${title}](./fonts/${slug}.mdx) — \`${escapeTableCell(family)}\``;
  });

  sections.push(links.join("\n"));

  return `${sections.join("\n\n")}\n`;
}

/**
 * Render an MDX documentation page for all components of a single type.
 */
export function renderRegistryItemsMdx(
  page: RegistryItemPage,
  systemTitle = "component registry",
  resolveVersion: (name: string, specifier: string) => string = (
    _name,
    specifier
  ) => specifier,
  cwd = process.cwd()
): string {
  const sections: string[] = [
    frontmatter({
      title: page.title,
      description: `${page.title} available in the ${systemTitle}.`
    }),
    `# ${page.title}`,
    `${page.items.length} \`${page.type}\` item${page.items.length === 1 ? "" : "s"} in the component registry.`
  ];

  const items = page.items.toSorted((a, b) =>
    (readString(a, "name") ?? "").localeCompare(readString(b, "name") ?? "")
  );

  for (const item of items) {
    sections.push(renderRegistryItem(item, resolveVersion, cwd));
  }

  return `${sections.join("\n\n")}\n`;
}

/** Output path (relative to the docs root) of a guideline page. */
export function guidelinePath(entry: GuidelineEntry): string {
  return `guidelines/${entry.path.split("/").map(toSlug).join("/")}.mdx`;
}

/**
 * Render a dedicated MDX documentation page for a single guideline.
 */
export function renderGuidelineMdx(
  entry: GuidelineEntry,
  systemTitle = "design system",
  pagePath = resolve(guidelinePath(entry)),
  preview?: GuidelinePreview
): string {
  const { guideline } = entry;
  const imports = renderGuidelineImports(guideline, pagePath, preview);

  return `${[
    frontmatter({
      title: guideline.title,
      description:
        guideline.description ??
        `${guideline.title} guideline for the ${systemTitle}.`,
      ...(guideline.version ? { version: guideline.version } : {})
    }),
    ...(imports ? [imports] : []),
    `# ${escapeMdx(guideline.title)}`,
    ...(guideline.version ? [`_Version ${escapeMdx(guideline.version)}_`] : []),
    renderGuidelineMdxBody(guideline, 1, preview)
  ].join("\n\n")}\n`;
}

/**
 * Render the guidelines index page, grouped by guideline directory.
 */
export function renderGuidelinesMdx(
  groups: GuidelineGroup[],
  systemTitle = "design system"
): string {
  const count = groups.reduce((sum, group) => sum + group.guidelines.length, 0);
  const sections: string[] = [
    frontmatter({
      title: "Guidelines",
      description: `Style guidelines for the ${systemTitle}.`
    }),
    `# Guidelines`,
    `${count} guideline${count === 1 ? "" : "s"} in the design system.`
  ];

  for (const group of groups) {
    if (group.title) {
      sections.push(`## ${escapeMdx(group.title)}`);
    }
    sections.push(
      group.guidelines
        .map(entry => {
          const description = entry.guideline.description;

          return `- [${escapeMdx(entry.guideline.title)}](./${guidelinePath(entry)})${
            description
              ? ` — ${escapeMdx(description.replaceAll(/\s+/g, " "))}`
              : ""
          }`;
        })
        .join("\n")
    );
  }

  return `${sections.join("\n\n")}\n`;
}

export { renderInstallMd };

const getCreateDocument =
  (outputPath: string) =>
  (
    file: string,
    content: string,
    language?: string
  ): GeneratorFunctionResult<Schema, DocgenGeneratePluginOptions>[string] => {
    return createDocument<Schema, DocgenGeneratePluginOptions>(
      joinPaths(outputPath, file),
      content,
      { name: "docgen" },
      (_: string, theme: string) => {
        return joinPaths(outputPath, slugifyThemeName(theme), file);
      },
      language
    );
  };

/**
 * Generate MDX documentation pages from a Razorwind schema.
 *
 * Produces an index page, one page per top-level token group, component
 * pages grouped by type, icon documentation, and a flattened `tokens.json`
 * manifest.
 */
export function generateDocs(
  spec: Schema,
  options: DocgenGeneratePluginOptions = {},
  cwd = process.cwd()
): GeneratorFunctionResult<Schema, DocgenGeneratePluginOptions> {
  const outputPath = options.outputPath ?? "docs/design-system";
  const identity = resolveSchemaIdentity(spec, { title: options.title });
  const title = identity.title ?? "Design System";
  const systemTitle = identity.title ?? "design system";

  const flat = flattenTokens(spec.tokens, {
    ...options,
    cssVarPrefix: options.cssVarPrefix ?? cssVarPrefixFromName(spec.name)
  });
  const groups = groupTokens(flat);
  const itemPages = options.skipRegistry
    ? []
    : extractRegistryItems(spec.components);
  const resolveVersion = createDependencyVersionResolver(cwd);
  const hasComponents = itemPages.length > 0;
  const icons = options.skipIcons ? [] : extractIcons(spec.icons);
  const fonts = options.skipFonts ? [] : extractFonts(spec.fonts);
  const guidelineGroups = options.skipGuidelines
    ? []
    : groupGuidelines(spec.guidelines);
  const guidelines = guidelineGroups.flatMap(group => group.guidelines);

  const createDoc = getCreateDocument(outputPath);

  const documents: GeneratorFunctionResult<
    Schema,
    DocgenGeneratePluginOptions
  > = {
    [join(outputPath, "index.mdx")]: createDoc(
      "index.mdx",
      renderIndexMdx({
        title,
        groups,
        hasComponents,
        componentPages: itemPages.map(page => ({
          slug: page.slug,
          title: page.title,
          count: page.items.length
        })),
        iconCount: icons.length,
        fontCount: fonts.length,
        guidelineCount: guidelines.length
      }),
      "mdx"
    )
  };

  for (const [group, tokens] of groups) {
    const path = joinPaths("tokens", `${toSlug(group)}.mdx`);
    documents[joinPaths(outputPath, path)] = createDoc(
      path,
      renderGroupMdx(group, tokens, systemTitle),
      "mdx"
    );
  }

  for (const page of itemPages) {
    const path = joinPaths("registry", `${page.slug}.mdx`);
    documents[joinPaths(outputPath, path)] = createDoc(
      path,
      renderRegistryItemsMdx(page, systemTitle, resolveVersion, cwd),
      "mdx"
    );
  }

  if (icons.length > 0) {
    const path = "icons.mdx";
    documents[joinPaths(outputPath, path)] = createDoc(
      path,
      renderIconsMdx(icons, systemTitle),
      "mdx"
    );
  }

  if (fonts.length > 0) {
    const path = "fonts.mdx";
    documents[joinPaths(outputPath, path)] = createDoc(
      path,
      renderFontsMdx(fonts, systemTitle),
      "mdx"
    );

    for (const [font, slug] of fontSlugs(fonts)) {
      const fontsPath = joinPaths("fonts", `${slug}.mdx`);
      documents[joinPaths(outputPath, fontsPath)] = createDoc(
        fontsPath,
        renderFontMdx(font, systemTitle, options.fontAssetsUrl),
        "mdx"
      );
    }
  }

  if (guidelines.length > 0) {
    const path = "guidelines.mdx";
    documents[joinPaths(outputPath, path)] = createDoc(
      path,
      renderGuidelinesMdx(guidelineGroups, systemTitle),
      "mdx"
    );

    // Split themes are written to a sub-directory, see `getCreateDocument`.
    const pagesRoot = resolve(
      cwd,
      outputPath,
      spec.theme ? slugifyThemeName(spec.theme) : ""
    );
    for (const entry of guidelines) {
      const guidelineFile = guidelinePath(entry);
      documents[joinPaths(outputPath, guidelineFile)] = createDoc(
        guidelineFile,
        renderGuidelineMdx(
          entry,
          systemTitle,
          resolve(pagesRoot, guidelineFile),
          options.guidelinePreview
        ),
        "mdx"
      );
    }
  }

  documents[joinPaths(outputPath, "tokens.json")] = createDoc(
    "tokens.json",
    `${JSON.stringify(flat, null, 2)}\n`,
    "json"
  );

  const installBody =
    options.installGuide ??
    renderInstallMd({
      outputPath,
      title
    });
  const installPath = "INSTALL.md";
  documents[joinPaths(outputPath, installPath)] = createDoc(
    installPath,
    installBody,
    "markdown"
  );

  return documents;
}

/**
 * Generate MDX documentation pages from a Razorwind schema.
 *
 * @example
 * ```ts
 * import { defineConfig } from "@razorwind/core";
 * import docgen from "@razorwind/docgen/generate";
 *
 * export default defineConfig({
 *   plugins: [docgen()]
 * });
 * ```
 */
export default definePlugin((options?: DocgenGeneratePluginOptions) => ({
  name: "docgen:generate",
  generate: async (spec, config) => {
    return generateDocs(
      spec,
      { fontAssetsUrl: config.fontAssetsUrl, ...options },
      config.cwd
    );
  }
}));
