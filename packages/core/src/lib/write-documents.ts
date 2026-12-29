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

import type { GeneratedDocument } from "@power-plant/core";
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import type { ScreenshotAsset } from "../types/screenshots";

/** Write every asset to a temporary file first, then move them into place. */
async function writeAssets(
  assets: readonly ScreenshotAsset[],
  cwd: string
): Promise<string[]> {
  const files = assets.map(({ path, bytes }) => {
    const filePath = resolve(cwd, path);

    return { bytes, filePath, tempPath: `${filePath}.${randomUUID()}.tmp` };
  });

  try {
    for (const { bytes, filePath, tempPath } of files) {
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(tempPath, bytes);
    }
    for (const { filePath, tempPath } of files) {
      await rename(tempPath, filePath);
    }
  } finally {
    // Settled, so one failed removal does not leave the others behind.
    await Promise.allSettled(
      files.map(async ({ tempPath }) => rm(tempPath, { force: true }))
    );
  }

  return files.map(file => file.filePath);
}

/**
 * Persist generator documents to disk.
 *
 * Power Plant's default `@power-plant/unstorage-output` is not always
 * resolvable from Razorwind, so the generator writes files itself.
 *
 * @param documents - Documents keyed by output path.
 * @param cwd - Directory used to resolve relative document paths.
 * @param assets - Binary files, written before the documents that link to them.
 * @returns Absolute paths that were written.
 */
export async function writeGeneratedDocuments(
  documents: Record<string, GeneratedDocument> | undefined,
  cwd: string,
  assets: readonly ScreenshotAsset[] = []
): Promise<string[]> {
  const written = await writeAssets(assets, cwd);

  for (const [key, document] of Object.entries(documents ?? {})) {
    const relativePath = document?.path || key;
    if (!relativePath) {
      continue;
    }

    const filePath = isAbsolute(relativePath)
      ? relativePath
      : resolve(cwd, relativePath);
    const content = (document?.chunks ?? [])
      .map(chunk => chunk.content ?? "")
      .join("");

    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content, "utf8");
    written.push(filePath);
  }

  return written;
}
