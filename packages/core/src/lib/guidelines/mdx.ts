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

import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yuku-parser";
import type { Guideline, Guidelines } from "../../schema/guidelines";
import { isGuideline, scanMarkdown } from "../../utils/group-guidelines";

const ESM_TYPES = new Set([
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
  "ExportAllDeclaration"
]);

/** Parse import / export statements, or return `undefined` when invalid. */
function parseEsm(source: string) {
  const { program, diagnostics } = parse(source, {
    lang: "tsx",
    sourceType: "module"
  });

  return diagnostics.some(({ severity }) => severity === "error") ||
    !program.body.every(({ type }) => ESM_TYPES.has(type))
    ? undefined
    : program.body;
}

/**
 * Split the top-level import / export statements from an MDX document.
 *
 * As in MDX, a statement block starts on its own paragraph and ends at the
 * first blank line where it is syntactically complete.
 */
export function extractImports(source: string): {
  imports: string;
  markdown: string;
} {
  const lines = scanMarkdown(source);
  const imports: string[] = [];
  const markdown: string[] = [];

  for (let index = 0; index < lines.length; index++) {
    const { text, fenced } = lines[index]!;
    const previous = lines[index - 1];
    const isBlockStart =
      previous === undefined ||
      previous.text.trim() === "" ||
      previous.heading !== undefined ||
      previous.fenced;
    if (fenced || !isBlockStart || !/^(?:import|export)\s/.test(text)) {
      markdown.push(text);
      continue;
    }

    let block: string | undefined;
    for (let end = index + 1; end <= lines.length; end++) {
      if (end < lines.length && lines[end]!.text.trim()) {
        continue;
      }

      const candidate = lines
        .slice(index, end)
        .map(line => line.text)
        .join("\n");
      if (parseEsm(candidate)) {
        block = candidate;
        index = end - 1;
        break;
      }
    }
    if (block === undefined) {
      throw new Error(`Invalid MDX import / export statement: "${text}"`);
    }
    imports.push(block);
  }

  return { imports: imports.join("\n"), markdown: markdown.join("\n") };
}

/** Rewrite relative import specifiers to `file:` URLs based on `directory`. */
export function resolveImports(source: string, directory: string): string {
  const body = parseEsm(source);
  if (!body) {
    throw new Error("The guideline imports are not valid import statements.");
  }

  let result = source;
  for (const node of body.toReversed()) {
    const specifier = "source" in node ? node.source : undefined;
    if (specifier && /^\.{1,2}(?:\/|$)/.test(specifier.value)) {
      const { href } = pathToFileURL(resolve(directory, specifier.value));
      result = `${result.slice(0, specifier.start)}"${href}"${result.slice(specifier.end)}`;
    }
  }

  return result;
}

/** Apply `transform` to a guideline, or to every guideline in a group. */
export function mapGuidelines(
  value: Guideline | Guidelines,
  transform: (guideline: Guideline) => Guideline
): Guideline | Guidelines {
  return isGuideline(value)
    ? transform(value)
    : Object.fromEntries(
        Object.entries(value).map(([key, child]) => [
          key,
          mapGuidelines(child, transform)
        ])
      );
}
