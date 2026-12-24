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

import { kebabCase } from "@stryke/string-format/kebab-case";
import { parse as parseYaml } from "yaml";
import type { Guideline, Guidelines } from "../../schema/guidelines";
import { scanMarkdown, shiftHeadings } from "../../utils/group-guidelines";
import { extractImports, mapGuidelines } from "./mdx";
import { isRecord, parseData, toGuideline } from "./parse-data";

const FRONT_MATTER_PATTERN =
  /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** Sub-headings that make the parent heading a guideline. */
const BODY_FIELDS = new Set(["content", "prefer", "avoid"]);
const FIELDS = new Set([
  ...BODY_FIELDS,
  "version",
  "description",
  "data",
  "related"
]);

interface Section {
  title: string;
  /** Heading level; `0` for the document root. */
  level: number;
  /** Lines between the heading and its first sub-heading. */
  intro: string[];
  /** Every line below the heading, sub-headings included. */
  lines: string[];
  children: Section[];
}

function parseSections(source: string): Section {
  const root: Section = {
    title: "",
    level: 0,
    intro: [],
    lines: [],
    children: []
  };
  let open = [root];

  for (const { text, heading } of scanMarkdown(source)) {
    if (heading) {
      open = open.filter(section => section.level < heading.level);
    }
    for (const section of open) {
      section.lines.push(text);
    }
    if (heading) {
      const section = { ...heading, intro: [], lines: [], children: [] };
      open.at(-1)!.children.push(section);
      open.push(section);
    } else {
      open.at(-1)!.intro.push(text);
    }
  }

  return root;
}

const text = (lines: string[]) => lines.join("\n").trim();

/** Section body with its headings renumbered to start at `#`. */
const body = (section: Section) =>
  shiftHeadings(text(section.lines), -section.level);

/** A `Prefer` / `Avoid` section whose only sub-heading is `Content`. */
function isSplitItem(section: Section): boolean {
  const [child, ...others] = section.children;

  return (
    /^(?:prefer|avoid)$/i.test(section.title) &&
    others.length === 0 &&
    child?.title.toLowerCase() === "content" &&
    !hasGuidelines(child)
  );
}

function fieldName(section: Section): string | undefined {
  const name = section.title.toLowerCase();

  // `Prefer` and `Avoid` may split their description from a `Content` heading.
  if (isSplitItem(section)) {
    return name;
  }

  // A field name with guidelines below it is a regular guideline or group name.
  return FIELDS.has(name) && !hasGuidelines(section) ? name : undefined;
}

function isGuidelineSection(section: Section): boolean {
  const fields = section.children.map(fieldName);

  // Unrecognized sub-headings are only accepted next to both `Prefer` and
  // `Avoid`, so that free-form markdown using e.g. a "Content" heading is not
  // mistaken for a structured guideline.
  return (
    (fields.includes("prefer") && fields.includes("avoid")) ||
    (fields.every(Boolean) && fields.some(field => BODY_FIELDS.has(field!)))
  );
}

function hasGuidelines(section: Section): boolean {
  if (isSplitItem(section)) {
    return false;
  }

  return isGuidelineSection(section) || section.children.some(hasGuidelines);
}

function parseRelated(section: Section): string[] {
  return section.lines
    .map(line => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim())
    .filter(Boolean);
}

/** Parse a fenced JSON / TOML / YAML block, or a plain YAML mapping or list. */
function parseDataSection(section: Section): Record<string, unknown> {
  const source = text(section.lines);
  if (!source) {
    return {};
  }

  // Fenced blocks hold the format in the info string, e.g. "```json".
  const [opening = "", ...lines] = source.split("\n");
  const fence = /^(?:`{3,}|~{3,})\s*(\w*)/.exec(opening);
  const parsed = fence
    ? parseData(lines.slice(0, -1).join("\n"), `.${fence[1] || "yaml"}`)
    : parseYaml(source);
  // `- key: value` lists parse to an array of single-key objects.
  const entries: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
  if (!entries.every(isRecord)) {
    throw new TypeError(
      `The "${section.title}" section must contain key / value pairs.`
    );
  }

  return Object.assign({}, ...entries) as Record<string, unknown>;
}

function toSectionGuideline(
  id: string,
  section: Section,
  frontMatter: Record<string, unknown> = {}
): Guideline {
  const attributes: Record<string, unknown> = { ...frontMatter };
  const extra: Record<string, unknown> = {};
  let data: Record<string, unknown> = {};
  const seen = new Set<string>();
  const parts: unknown[] = [];
  let set: Record<string, unknown> | undefined;

  if (section.title) {
    attributes.title = section.title;
  }

  for (const child of section.children) {
    const field = fieldName(child);
    const key = field ?? kebabCase(child.title);
    if (seen.has(key)) {
      throw new Error(
        `Guideline "${id}" has multiple "${child.title}" headings.`
      );
    }
    if (!field || !BODY_FIELDS.has(field)) {
      seen.add(key);
    }

    if (!field && hasGuidelines(child)) {
      throw new Error(
        `Guideline "${id}" cannot contain the nested guideline "${child.title}".`
      );
    }

    if (field === "data") {
      data = parseDataSection(child);
    } else if (field === "related") {
      attributes.related = parseRelated(child);
    } else if (field === "content") {
      parts.push(body(child));
      set = undefined;
    } else if (field === "prefer" || field === "avoid") {
      // Consecutive `Prefer` and `Avoid` headings form a set, in either order.
      // A set that is left incomplete is rejected by `toGuideline`.
      if (!set || field in set) {
        set = {};
        parts.push(set);
      }
      set[field] = isSplitItem(child)
        ? {
            description: text(child.intro) || undefined,
            content: body(child.children[0]!)
          }
        : body(child);
    } else if (field) {
      attributes[field] = body(child);
    } else {
      extra[key] = body(child);
    }
  }
  attributes.content = parts.length === 1 ? parts[0] : parts;

  const description = text(section.intro);
  if (description) {
    attributes.description = description;
  }

  return toGuideline(id, {
    ...attributes,
    data: {
      ...(isRecord(frontMatter.data) ? frontMatter.data : {}),
      ...extra,
      ...data
    }
  });
}

function toGroup(section: Section): Guidelines {
  const guidelines: Guidelines = {};

  for (const child of section.children) {
    const id = kebabCase(child.title);
    let value: Guideline | Guidelines;
    if (isGuidelineSection(child)) {
      value = toSectionGuideline(id, child);
    } else if (hasGuidelines(child)) {
      value = toGroup(child);
    } else if (text(child.lines)) {
      // A heading without any field sub-headings is a free-form guideline.
      value = toGuideline(id, { title: child.title, content: body(child) });
    } else {
      continue;
    }

    if (Object.hasOwn(guidelines, id)) {
      throw new Error(`Multiple guidelines are titled "${child.title}".`);
    }
    guidelines[id] = value;
  }

  return guidelines;
}

function parseDocument(
  id: string,
  markdown: string,
  frontMatter: Record<string, unknown>
): Guideline | Guidelines {
  const root = parseSections(markdown);
  if (!hasGuidelines(root)) {
    return toGuideline(id, { ...frontMatter, content: markdown.trim() });
  }
  if (isGuidelineSection(root)) {
    return toSectionGuideline(id, root, frontMatter);
  }

  const [title, ...others] = root.children;
  if (!title || others.length > 0) {
    return toGroup(root);
  }

  return isGuidelineSection(title)
    ? toSectionGuideline(id, title, frontMatter)
    : toGroup(title);
}

/**
 * Parse a markdown file holding one or more guidelines.
 *
 * Guideline titles are headings, followed by an optional description paragraph
 * and sub-headings for the remaining properties: `Content`, or `Prefer` and
 * `Avoid`, plus the optional `Version`, `Data` and `Related`. The content
 * headings can be combined and repeated, which results in a list of content in
 * document order. Unrecognized sub-headings are kept in `data`. The text below `Prefer` / `Avoid` is their
 * content, unless they have a single `Content` sub-heading, in which case the
 * text above it is their description. Headings above guidelines become groups,
 * except for a single top-level heading, which is the document title.
 *
 * ```md
 * # Buttons
 *
 * How to use buttons.
 *
 * ## Prefer
 *
 * One primary button per view.
 *
 * ## Avoid
 *
 * Stacking primary buttons.
 * ```
 *
 * Files without this structure are a single guideline whose content is the
 * whole document. Frontmatter attributes apply to files holding a single
 * guideline; unrecognized attributes are kept in `data`.
 *
 * @param id - The guideline key, used for the title-cased fallback title.
 * @param source - The raw markdown file contents.
 * @param format - Use `mdx` to support JSX. The import / export statements of
 * the document are then stored in the `imports` of each guideline.
 */
export function parseGuidelineMarkdown(
  id: string,
  source: string,
  format: "md" | "mdx" = "md"
): Guideline | Guidelines {
  const match = FRONT_MATTER_PATTERN.exec(source);
  const parsed: unknown = match?.[1] ? parseYaml(match[1]) : undefined;
  const { content: _content, ...frontMatter } = isRecord(parsed) ? parsed : {};
  const document = source.slice(match?.[0].length ?? 0).replace(/^\uFEFF/, "");
  if (format === "md") {
    return parseDocument(id, document, frontMatter);
  }

  const { imports, markdown } = extractImports(document);

  return mapGuidelines(parseDocument(id, markdown, frontMatter), guideline => ({
    ...guideline,
    format,
    ...(imports ? { imports } : {})
  }));
}
