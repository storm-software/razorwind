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

import type { ExecutionContext } from "@power-plant/core";
import { existsSync } from "@stryke/fs/exists";
import { isDirectory } from "@stryke/fs/is-file";
import { isSetString } from "@stryke/type-checks/is-set-string";
import { createDefu } from "defu";
import { readdir, readFile } from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  resolve
} from "node:path";
import type { Schema } from "../../schema";
import type { Guideline, Guidelines } from "../../schema/guidelines";
import type { Config } from "../../types/config";
import { isGuideline } from "../../utils/group-guidelines";
import { mapGuidelines, resolveImports } from "./mdx";
import { DATA_EXTENSIONS, parseGuidelineData } from "./parse-data";
import { parseGuidelineMarkdown } from "./parse-markdown";

const MARKDOWN_EXTENSIONS = new Set([".md", ".mdx", ".markdown"]);

function isGuidelineFile(name: string): boolean {
  const extension = extname(name).toLowerCase();

  return MARKDOWN_EXTENSIONS.has(extension) || DATA_EXTENSIONS.has(extension);
}

async function readGuidelineFile(
  path: string
): Promise<[string, Guideline | Guidelines]> {
  const extension = extname(path);
  const id = basename(path, extension);
  try {
    const source = await readFile(path, "utf8");

    const parsed = MARKDOWN_EXTENSIONS.has(extension.toLowerCase())
      ? parseGuidelineMarkdown(
          id,
          source,
          extension.toLowerCase() === ".mdx" ? "mdx" : "md"
        )
      : parseGuidelineData(id, source, extension);

    // Generated pages live elsewhere, so pin relative imports to this file.
    return [
      id,
      mapGuidelines(parsed, guideline =>
        guideline.imports
          ? {
              ...guideline,
              imports: resolveImports(guideline.imports, dirname(path))
            }
          : guideline
      )
    ];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse guideline "${path}": ${message}`);
  }
}

/** Merge groups recursively; a later guideline replaces an earlier one. */
function mergeGuidelines(target: Guidelines, source: Guidelines): void {
  for (const [key, value] of Object.entries(source)) {
    const existing = Object.hasOwn(target, key) ? target[key] : undefined;
    if (existing && !isGuideline(existing) && !isGuideline(value)) {
      mergeGuidelines(existing, value);
    } else {
      target[key] = value;
    }
  }
}

/**
 * Overlay inline guidelines on loaded ones. The attributes of a guideline are
 * merged, but lists and `content` are replaced as a whole.
 */
export const overlayGuidelines = createDefu((object, key, value) => {
  if (Array.isArray(value) || key === "content") {
    object[key] = value;

    return true;
  }

  return false;
}) as (inline: Guidelines, loaded: Guidelines) => Guidelines;

async function loadGuidelinesDirectory(directory: string): Promise<Guidelines> {
  const guidelines: Guidelines = {};
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries.toSorted((a, b) =>
    a.name.localeCompare(b.name)
  )) {
    if (entry.name.startsWith(".")) {
      continue;
    }

    const entryPath = join(directory, entry.name);
    let loaded: [string, Guideline | Guidelines];
    if (entry.isDirectory()) {
      loaded = [entry.name, await loadGuidelinesDirectory(entryPath)];
    } else if (entry.isFile() && isGuidelineFile(entry.name)) {
      loaded = await readGuidelineFile(entryPath);
    } else {
      continue;
    }

    const [id, value] = loaded;
    if (Object.keys(value).length > 0) {
      mergeGuidelines(guidelines, { [id]: value });
    }
  }

  return guidelines;
}

/**
 * Load guidelines from the `guidelinesPath` files and directories. Markdown,
 * MDX, JSON (JSON5 / JSONC), YAML and TOML files are supported.
 *
 * - A file holding a single guideline is keyed by its file name (without
 *   extension).
 * - A file holding multiple guidelines becomes a group keyed by its file name
 *   when found in a directory. When `guidelinesPath` points at the file itself,
 *   its guidelines are added at the top level.
 * - Sub-directories become nested groups keyed by the directory name.
 */
export async function loadGuidelines(
  context: ExecutionContext<Schema, Config, void>
): Promise<Guidelines> {
  const { guidelinesPath } = context.options;
  const paths = (
    Array.isArray(guidelinesPath) ? guidelinesPath : [guidelinesPath]
  ).filter(isSetString);

  const guidelines: Guidelines = {};
  for (const path of paths) {
    const absolute = isAbsolute(path) ? path : resolve(context.cwd, path);
    if (!existsSync(absolute)) {
      continue;
    }

    if (isDirectory(absolute)) {
      mergeGuidelines(guidelines, await loadGuidelinesDirectory(absolute));
    } else if (isGuidelineFile(absolute)) {
      const [id, value] = await readGuidelineFile(absolute);
      mergeGuidelines(guidelines, isGuideline(value) ? { [id]: value } : value);
    }
  }

  return guidelines;
}
