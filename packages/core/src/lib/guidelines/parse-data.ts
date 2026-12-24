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

import { titleCase } from "@stryke/string-format/title-case";
import JSON5 from "json5";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import type { Guideline, Guidelines } from "../../schema/guidelines";
import { guidelineSchema, guidelineSetSchema } from "../../schema/guidelines";

export const DATA_EXTENSIONS = new Set([
  ".json",
  ".jsonc",
  ".json5",
  ".yaml",
  ".yml",
  ".toml"
]);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Parse JSON (JSON5 / JSONC), TOML or YAML based on the file extension. */
export function parseData(source: string, extension: string): unknown {
  const contents = source.replace(/^\uFEFF/, "");
  switch (extension.toLowerCase()) {
    case ".json":
    case ".jsonc":
    case ".json5":
      return JSON5.parse(contents);
    case ".toml":
      return parseToml(contents);
    default:
      return parseYaml(contents);
  }
}

/** Whether a `prefer` / `avoid` value is a set item, not a nested group. */
function isSetItem(value: unknown): boolean {
  return isRecord(value)
    ? "content" in value ||
        typeof value.label === "string" ||
        typeof value.description === "string"
    : value != null;
}

/** Fill in the fixed label; a bare value is shorthand for `{ content }`. */
function toSetItem(label: "Prefer" | "Avoid", value: unknown): unknown {
  if (value == null) {
    return undefined;
  }

  return { label, ...(isRecord(value) ? value : { content: value }) };
}

/** Whether a value has `prefer` / `avoid` items. */
function isSet(value: unknown): boolean {
  return isRecord(value) && (isSetItem(value.prefer) || isSetItem(value.avoid));
}

/** Validate without the keys that have no value. */
function parseWith<T>(
  id: string,
  schema: z.ZodType<T>,
  value: Record<string, unknown>
): T {
  const result = schema.safeParse(
    Object.fromEntries(Object.entries(value).filter(([, item]) => item != null))
  );
  if (!result.success) {
    throw new Error(
      `Guideline "${id}" is invalid:\n${z.prettifyError(result.error)}`
    );
  }

  return result.data;
}

/** Expand the shorthands of a content part, or of each part in a list. */
function toContent(id: string, value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(part => toContent(id, part));
  }

  // Validated here, as errors nested in a union do not name the invalid key.
  return isRecord(value)
    ? parseWith(id, guidelineSetSchema, {
        prefer: toSetItem("Prefer", value.prefer),
        avoid: toSetItem("Avoid", value.avoid)
      })
    : value;
}

/**
 * Build a validated guideline from raw attributes. The title falls back to the
 * `name` alias, then to the title-cased `id`, and unrecognized attributes are kept in `data`.
 * Top-level `prefer` and `avoid` are shorthand for a `content` with both.
 */
export function toGuideline(
  id: string,
  attributes: Record<string, unknown>
): Guideline {
  const {
    name,
    title = name,
    version,
    description,
    related,
    content,
    prefer,
    avoid,
    data,
    format,
    imports,
    ...rest
  } = attributes;
  const hasSet = prefer != null || avoid != null;
  if (hasSet && content != null) {
    throw new Error(
      `Guideline "${id}" must define either "content" or "prefer" and "avoid", not both. Use a "content" list to combine them.`
    );
  }

  const extra = {
    ...rest,
    ...(isRecord(data) ? data : data == null ? {} : { data })
  };

  return parseWith(id, guidelineSchema, {
    title: title == null || title === "" ? titleCase(id) : title,
    version: version == null || version === "" ? undefined : String(version),
    description,
    related:
      typeof related === "string"
        ? related
            .split(",")
            .map(item => item.trim())
            .filter(Boolean)
        : related,
    content: toContent(id, hasSet ? { prefer, avoid } : content),
    data: Object.keys(extra).length > 0 ? extra : undefined,
    format,
    imports
  });
}

function normalize(id: string, value: unknown): Guideline | Guidelines {
  if (!isRecord(value)) {
    throw new TypeError(
      `Expected "${id}" to be a guideline or a group of guidelines.`
    );
  }

  // Group members are always objects, so a primitive here means a guideline.
  if (
    ["title", "name", "content"].some(
      key => value[key] != null && !isRecord(value[key])
    ) ||
    isSet(value) ||
    isSet(value.content)
  ) {
    return toGuideline(id, value);
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !key.startsWith("$"))
      .map(([key, child]) => [key, normalize(key, child)])
  );
}

/**
 * Parse a JSON, YAML or TOML file holding either a single guideline or a
 * (nested) record of guidelines. `$`-prefixed keys such as `$schema` are
 * ignored.
 *
 * @param id - The guideline key, used for the title-cased fallback title.
 * @param source - The raw file contents.
 * @param extension - The file extension, including the leading dot.
 */
export function parseGuidelineData(
  id: string,
  source: string,
  extension: string
): Guideline | Guidelines {
  return normalize(id, parseData(source, extension) ?? {});
}
