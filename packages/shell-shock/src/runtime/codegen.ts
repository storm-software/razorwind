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

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

/**
 * Stands in for the output directory in documents generated at build time, both
 * in their paths and in content that mentions the directory (`INSTALL.md`).
 *
 * ponytail: relative imports from Storybook guideline pages to project files are
 * computed for a directory one level deep; rebase them on write if needed.
 */
export const CODEGEN_OUTPUT = "__RAZORWIND_OUTPUT__";

/** Generated file contents keyed by path, rooted at {@link CODEGEN_OUTPUT}. */
export type CodegenDocuments = Record<string, string>;

/**
 * Write the documents of a `codegen` sub-command to the `output` directory.
 *
 * @returns The paths written, relative to `cwd` unless `output` is absolute.
 */
export async function writeCodegenDocuments(
  documents: CodegenDocuments,
  output: string,
  cwd = process.cwd()
): Promise<string[]> {
  if (!output?.trim()) {
    throw new Error("Pass --output with the directory to write to.");
  }

  const directory = output.replaceAll("\\", "/").replace(/(?<=.)\/+$/, "");
  // A replacer function keeps `$` sequences in the directory name literal.
  const relocate = (text: string) =>
    text.replaceAll(CODEGEN_OUTPUT, () => directory);
  const written: string[] = [];

  for (const [key, content] of Object.entries(documents)) {
    const path = relocate(key);
    const file = resolve(cwd, path);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, relocate(content), "utf8");
    written.push(path);
  }

  return written;
}
