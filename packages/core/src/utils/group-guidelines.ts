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

import type {
  Guideline,
  Guidelines,
  GuidelineSetItem
} from "../schema/guidelines";
import { titleCase } from "./title-case";

export interface GuidelineEntry {
  /** The guideline key (a file name, heading slug or data file key). */
  id: string;
  /** Slash-joined path of group keys and the guideline id. */
  path: string;
  guideline: Guideline;
}

export interface GuidelineGroup {
  /** Slash-joined group keys; empty for top-level guidelines. */
  id: string;
  /** Title-cased group label (`" / "` joined); empty for top-level guidelines. */
  title: string;
  guidelines: GuidelineEntry[];
}

/** Distinguish a {@link Guideline} leaf from a nested {@link Guidelines} group. */
export function isGuideline(value: Guideline | Guidelines): value is Guideline {
  // Group members are always objects, so a string `title` only exists on leaves.
  return typeof value.title === "string";
}

export interface MarkdownLine {
  text: string;
  /** Set when the line is an ATX heading outside of a fenced code block. */
  heading?: { level: number; title: string };
  /** Set when the line belongs to a fenced code block. */
  fenced?: true;
}

/** Split markdown into lines, marking headings that are outside code fences. */
export function scanMarkdown(content: string): MarkdownLine[] {
  // ponytail: ATX headings only, use a markdown parser if setext headings matter
  let fence: string | undefined;

  return content.split(/\r?\n/).map(text => {
    const marker = /^\s*(`{3,}|~{3,})(?![`~])(.*)$/.exec(text);
    if (fence) {
      if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) {
        fence = undefined;
      }
      return { text, fenced: true };
    }
    if (marker) {
      fence = marker[1];
      return { text, fenced: true };
    }

    const heading = /^ {0,3}(#{1,6})(?:[ \t](.*))?$/.exec(text);

    return heading
      ? {
          text,
          heading: {
            level: heading[1]!.length,
            title: (heading[2] ?? "")
              .replace(/(?:^|[ \t]+)#+[ \t]*$/, "")
              .trim()
          }
        }
      : { text };
  });
}

/**
 * Shift markdown headings down by `levels` (up when negative), clamped between
 * `#` and `######`. Fenced code blocks are left untouched.
 */
export function shiftHeadings(content: string, levels: number): string {
  return scanMarkdown(content)
    .map(({ text, heading }) =>
      heading
        ? text.replace(
            /#+/,
            "#".repeat(Math.min(6, Math.max(1, heading.level + levels)))
          )
        : text
    )
    .join("\n");
}

/**
 * Render showcase content as markdown: strings are markdown or a media URL,
 * any other data becomes a JSON code block.
 */
function renderItemContent(content: unknown, alt: string): string {
  if (typeof content !== "string") {
    return `\`\`\`json\n${JSON.stringify(content, null, 2)}\n\`\`\``;
  }

  const value = content.trim();
  if (!/^https?:\/\/\S+$/i.test(value) || !URL.canParse(value)) {
    return value;
  }

  return /\.(?:apng|avif|gif|jpe?g|png|svg|webp)$/i.test(
    new URL(value).pathname
  )
    ? `![${alt}](${value})`
    : `[${value}](${value})`;
}

/**
 * Prepare a guideline for rendering under a heading the generator emits itself
 * (at `level`): the description, then each content part in order (markdown, or
 * `Prefer` / `Avoid` sections), then the related items.
 *
 * A leading `# <title>` in the content duplicating the guideline title is dropped
 * and remaining headings are nested below `level`.
 *
 * @param guideline - The guideline to render.
 * @param level - The level of the heading the body is rendered under.
 * @param wrapContent - Wraps the rendered content of `Prefer` / `Avoid` items.
 */
export function renderGuidelineBody(
  guideline: Guideline,
  level: number,
  wrapContent: (content: string, item: GuidelineSetItem) => string = content =>
    content
): string {
  const section = (title: string, body: string) =>
    `${"#".repeat(Math.min(6, level + 1))} ${title}\n\n${body}`;
  const sections: string[] = [];

  if (guideline.description) {
    sections.push(guideline.description.trim());
  }

  const renderItem = (item: GuidelineSetItem) => {
    const { label, description } = item;
    const content = shiftHeadings(
      renderItemContent(item.content, `${guideline.title} (${label})`),
      level + 1
    );

    return section(
      label,
      [description?.trim(), content && wrapContent(content, item)]
        .filter(Boolean)
        .join("\n\n")
    );
  };

  const parts = [guideline.content].flat();
  for (const [index, part] of parts.entries()) {
    if (typeof part !== "string") {
      sections.push(renderItem(part.prefer), renderItem(part.avoid));
      continue;
    }

    // Without a divider, the text would read as part of the `Avoid` section.
    if (index > 0 && typeof parts[index - 1] !== "string") {
      sections.push("---");
    }

    const [first, ...rest] = scanMarkdown(part.trim());
    const isDuplicateTitle =
      index === 0 &&
      first?.heading?.level === 1 &&
      first.heading.title.toLowerCase() ===
        guideline.title.trim().toLowerCase();
    const content = isDuplicateTitle
      ? rest.map(({ text }) => text).join("\n")
      : part;
    sections.push(shiftHeadings(content.trim(), level));
  }

  if (guideline.related?.length) {
    sections.push(
      section("Related", guideline.related.map(item => `- ${item}`).join("\n"))
    );
  }

  return sections.filter(Boolean).join("\n\n");
}

/**
 * Flatten nested {@link Guidelines} into sorted groups. Top-level guidelines
 * come first (group `id` of `""`), followed by nested groups by path.
 */
export function groupGuidelines(
  guidelines: Guidelines | undefined
): GuidelineGroup[] {
  const groups = new Map<string, GuidelineGroup>();

  const visit = (record: Guidelines, keys: string[]) => {
    for (const [key, value] of Object.entries(record)) {
      if (!isGuideline(value)) {
        visit(value, [...keys, key]);
        continue;
      }

      const id = keys.join("/");
      let group = groups.get(id);
      if (!group) {
        group = { id, title: keys.map(titleCase).join(" / "), guidelines: [] };
        groups.set(id, group);
      }
      group.guidelines.push({
        id: key,
        path: [...keys, key].join("/"),
        guideline: value
      });
    }
  };
  visit(guidelines ?? {}, []);

  return [...groups.values()]
    .toSorted((a, b) => a.id.localeCompare(b.id))
    .map(group => ({
      ...group,
      guidelines: group.guidelines.toSorted((a, b) =>
        a.guideline.title.localeCompare(b.guideline.title)
      )
    }));
}
