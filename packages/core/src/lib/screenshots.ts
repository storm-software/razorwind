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
import { Buffer } from "node:buffer";
import { realpath } from "node:fs/promises";
import { dirname, isAbsolute, posix, relative, resolve, sep } from "node:path";
import type {
  ScreenshotAsset,
  ScreenshotCapture,
  ScreenshotCaptureContext,
  ScreenshotExample,
  ScreenshotFile,
  ScreenshotProvider,
  ScreenshotRequest,
  ScreenshotTheme
} from "../types/screenshots";

interface SourceTag {
  scope: symbol;
  id: string;
}

interface Shot {
  request: ScreenshotRequest;
  theme: ScreenshotTheme;
  example: ScreenshotExample;
  files: ScreenshotFile[];
  path: string;
}

interface Guide {
  key: string;
  document: GeneratedDocument;
  path: string;
  request: ScreenshotRequest;
  shots: Shot[];
}

function documentText(document: GeneratedDocument): string {
  return (document.chunks ?? []).map(chunk => chunk.content ?? "").join("");
}

function toPosix(path: string): string {
  return sep === "\\" ? path.replaceAll("\\", "/") : path;
}

function pathStem(path: string): string {
  return posix.basename(path, posix.extname(path));
}

/** Turn a theme key into one directory name. */
function toSegment(value: string): string {
  // eslint-disable-next-line no-control-regex
  const segment = value.replaceAll(/[\\/:*?"<>|\u0000-\u001F]+/g, "-").trim();
  if (!segment || /^\.+$/.test(segment)) {
    throw new Error(`Cannot name a screenshot directory after "${value}".`);
  }

  return segment;
}

function assertPng(bytes: unknown): asserts bytes is Uint8Array {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError("The capture must return a Uint8Array of PNG bytes.");
  }

  const png = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    png.length < 45 ||
    png.toString("latin1", 0, 8) !== "\u0089PNG\r\n\u001A\n" ||
    png.toString("latin1", 12, 16) !== "IHDR" ||
    png.toString("latin1", png.length - 8, png.length - 4) !== "IEND"
  ) {
    throw new Error("The capture did not return a complete PNG image.");
  }
  if (png.readUInt32BE(16) === 0 || png.readUInt32BE(20) === 0) {
    throw new Error("The capture returned an empty PNG image.");
  }
}

/** Reject a destination that an existing symlink would move out of the guide. */
async function assertInsideGuide(
  guideDirectory: string,
  destination: string
): Promise<void> {
  const real = async (path: string) => realpath(path).catch(() => undefined);
  const root = await real(guideDirectory);
  if (!root) {
    return;
  }

  let directory = dirname(destination);
  while (directory !== guideDirectory) {
    const target = await real(directory);
    if (target) {
      const path = relative(root, target);
      if (path === ".." || path.startsWith(`..${sep}`) || isAbsolute(path)) {
        throw new Error(
          `Screenshot path "${destination}" leaves the guide's directory through a symbolic link.`
        );
      }
      return;
    }
    directory = dirname(directory);
  }
}

async function captureWithTimeout(
  capture: ScreenshotCapture,
  context: Omit<ScreenshotCaptureContext, "signal">,
  timeout: number
): Promise<Uint8Array> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;

  try {
    return await Promise.race([
      capture({ ...context, signal: controller.signal }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(`The capture timed out after ${timeout} ms.`);
          reject(error);
          controller.abort(error);
        }, timeout);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function escapeMarkdown(text: string): string {
  return text
    .replaceAll(/\s+/g, " ")
    .trim()
    .replaceAll(/[\\`*_[\]<>&#~]/g, String.raw`\$&`);
}

function toUrl(path: string): string {
  const encoded = path
    .split("/")
    .map(segment =>
      encodeURIComponent(segment).replaceAll("(", "%28").replaceAll(")", "%29")
    )
    .join("/");

  return `./${encoded}`;
}

function renderSection(guide: Guide): string {
  const lines = ["## Screenshots"];
  let theme: ScreenshotTheme | undefined;

  for (const shot of guide.shots) {
    const name = escapeMarkdown(shot.theme.displayName);
    if (shot.theme !== theme) {
      theme = shot.theme;
      lines.push(`### ${name}`);
    }
    const url = toUrl(posix.relative(posix.dirname(guide.path), shot.path));
    lines.push(`![${name} — ${escapeMarkdown(shot.example.alt)}](${url})`);
  }

  return `${lines.join("\n\n")}\n`;
}

function withSection(guide: Guide): GeneratedDocument {
  const { screenshots: _, ...data } = guide.document.meta?.data as Record<
    string,
    unknown
  >;
  const document = {
    ...guide.document,
    meta: { ...guide.document.meta, data } as GeneratedDocument["meta"]
  };
  if (!guide.request.includeInGuide) {
    return document;
  }

  const text = documentText(document);
  const gap =
    !text || text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";

  return {
    ...document,
    chunks: [
      ...(document.chunks ?? []),
      { content: `${gap}${renderSection(guide)}` }
    ]
  };
}

/** Match guides to their final theme documents and decide every image path. */
function planGuides(documents: Record<string, GeneratedDocument>): Guide[] {
  const entries = Object.entries(documents).map(([key, document]) => ({
    key,
    document,
    path: toPosix(document.path || key)
  }));
  const sources = new Map<symbol, Map<string, ScreenshotFile>>();

  for (const { document, path } of entries) {
    const tags = document.meta?.data?.screenshotSource as
      SourceTag[] | undefined;
    // Two tags mean two plugins wrote this path, so neither owns the result.
    if (tags?.length !== 1) {
      continue;
    }
    const { scope, id } = tags[0]!;
    const files = sources.get(scope) ?? new Map<string, ScreenshotFile>();
    files.set(id, { path, content: documentText(document) });
    sources.set(scope, files);
  }

  const guides: Guide[] = [];
  for (const { key, document, path } of entries) {
    const requests = document.meta?.data?.screenshots as
      ScreenshotRequest[] | undefined;
    if (!requests?.length) {
      continue;
    }
    if (requests.length > 1) {
      throw new Error(
        `Plugins ${requests.map(request => `"${request.plugin}"`).join(" and ")} both write "${path}", so its screenshots are ambiguous. Give each plugin its own outputPath.`
      );
    }
    guides.push({ key, document, path, request: requests[0]!, shots: [] });
  }

  for (const guide of guides) {
    const { request } = guide;
    const directory = posix.dirname(guide.path);
    const shared = guides.some(
      other => other !== guide && posix.dirname(other.path) === directory
    );

    for (const source of request.themes) {
      const files = source.documents.map(id => {
        const file = sources.get(request.scope)?.get(id);
        if (!file) {
          throw new Error(
            `Screenshots in "${guide.path}" need the "${request.plugin}" file "${id}", but another plugin or config run replaced it. Give each its own outputPath.`
          );
        }
        return file;
      });
      const theme: ScreenshotTheme = {
        id: toSegment(source.id ?? source.member ?? pathStem(files[0]!.path)),
        displayName: source.displayName,
        member: source.member
      };

      for (const example of request.examples) {
        guide.shots.push({
          request,
          theme,
          example,
          files,
          path: posix.join(
            directory,
            request.directory,
            // Split passes can write INSTALL-dark.md beside INSTALL-light.md.
            shared ? toSegment(pathStem(guide.path)) : "",
            theme.id,
            `${example.id}.png`
          )
        });
      }
    }
  }

  return guides;
}

/**
 * Render every pending screenshot request against the final documents.
 *
 * Returns the documents with their guide sections added, plus the images to
 * write. Guides move to the end so they are written after the files they link
 * to. Nothing is written here, and any failed capture rejects the whole call.
 *
 * @param documents - Final documents, after path rewriting and formatting.
 * @param cwd - Directory used to resolve relative document paths.
 */
export async function materializeScreenshots(
  documents: Record<string, GeneratedDocument> | undefined,
  cwd: string = process.cwd()
): Promise<{
  documents: Record<string, GeneratedDocument>;
  assets: ScreenshotAsset[];
}> {
  const guides = planGuides(documents ?? {});
  if (guides.length === 0) {
    return { documents: documents ?? {}, assets: [] };
  }

  // Compare without case, because macOS and Windows would overwrite.
  const claimed = new Set(
    Object.entries(documents ?? {}).map(([key, document]) =>
      resolve(cwd, document.path || key).toLowerCase()
    )
  );
  for (const guide of guides) {
    for (const shot of guide.shots) {
      const destination = resolve(cwd, shot.path);
      if (claimed.has(destination.toLowerCase())) {
        throw new Error(
          `Screenshot path "${shot.path}" is used by more than one generated file. Change the theme name, example id, or screenshots.directory.`
        );
      }
      claimed.add(destination.toLowerCase());
      await assertInsideGuide(resolve(cwd, dirname(guide.path)), destination);
    }
  }

  const sessions = new Map<
    ScreenshotProvider,
    Awaited<ReturnType<ScreenshotProvider["open"]>>
  >();
  const assets: ScreenshotAsset[] = [];

  try {
    for (const { request, theme, example, files, path } of guides.flatMap(
      guide => guide.shots
    )) {
      try {
        let { capture } = request;
        if (!capture) {
          const provider = request.provider!;
          const session = sessions.get(provider) ?? (await provider.open());
          sessions.set(provider, session);
          capture = session.capture;
        }

        const bytes = await captureWithTimeout(
          capture,
          { plugin: request.plugin, theme, example, files },
          request.timeout
        );
        assertPng(bytes);
        assets.push({ path, bytes });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Screenshot failed for plugin "${request.plugin}", theme "${theme.displayName}", example "${example.id}": ${reason}\nNo files were written. Fix the capture, or set screenshots: false on "${request.plugin}".`,
          { cause: error }
        );
      }
    }
  } finally {
    await Promise.allSettled(
      [...sessions.values()].map(async session => session.close())
    );
  }

  const result = { ...documents };
  for (const guide of guides) {
    delete result[guide.key];
    result[guide.key] = withSection(guide);
  }

  return { documents: result, assets };
}
