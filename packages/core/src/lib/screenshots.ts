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
  ScreenshotExample,
  ScreenshotFile,
  ScreenshotProvider,
  ScreenshotRequest,
  ScreenshotSession,
  ScreenshotTheme
} from "../types/screenshots";
import { withCleanup } from "../utils/screenshots";

/** Time a renderer gets to stop or close, in milliseconds. */
const CLEANUP_TIMEOUT = 5000;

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

interface OpenSession {
  plugin: string;
  session: ScreenshotSession;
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

/** Reject with `error` when `work` takes longer than `limit` milliseconds. */
async function within<T>(
  work: Promise<T>,
  limit: number,
  error: Error
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(error);
        }, limit);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Run a step with a time limit. When it runs out, abort the step and give it a
 * moment to clean up. `discard` disposes a result that arrives too late, even
 * after this function has returned.
 */
async function runStep<T>(
  name: string,
  timeout: number,
  step: (signal: AbortSignal) => Promise<T>,
  discard?: (late: T) => Promise<void>
): Promise<T> {
  const controller = new AbortController();
  const timedOut = new Error(`${name} timed out after ${timeout} ms.`);
  // The wrapper turns a synchronous throw into a rejection.
  const work = (async () => step(controller.signal))();

  try {
    return await within(work, timeout, timedOut);
  } catch (error) {
    if (error !== timedOut) {
      throw error;
    }
    controller.abort(timedOut);

    return withCleanup<never>(
      async () => {
        throw timedOut;
      },
      async () =>
        within(
          // A rejection here is only the aborted step stopping.
          work.then(discard, () => undefined),
          CLEANUP_TIMEOUT,
          new Error(`${name} did not stop within ${CLEANUP_TIMEOUT} ms.`)
        )
    );
  }
}

/** Close every session, and report the ones that fail or hang. */
async function closeSessions(
  sessions: ReadonlyMap<ScreenshotProvider, OpenSession>
): Promise<void> {
  const results = await Promise.allSettled(
    [...sessions.values()].map(async ({ plugin, session }) =>
      within(
        session.close(),
        CLEANUP_TIMEOUT,
        new Error(`It did not close within ${CLEANUP_TIMEOUT} ms.`)
      ).catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
          `The screenshot renderer for plugin "${plugin}" did not close: ${reason}`,
          { cause: error }
        );
      })
    )
  );
  const errors = results.flatMap(result =>
    result.status === "rejected" ? [result.reason as Error] : []
  );
  if (errors.length > 0) {
    throw new Error(errors.map(error => error.message).join("\n"), {
      cause: errors[0]
    });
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

  const sessions = new Map<ScreenshotProvider, OpenSession>();
  const render = async ({
    request,
    theme,
    example,
    files,
    path
  }: Shot): Promise<ScreenshotAsset> => {
    const { plugin, provider, timeout } = request;
    try {
      let { capture } = request;
      if (!capture) {
        let open = sessions.get(provider!);
        if (!open) {
          const session = await runStep(
            "Starting the renderer",
            timeout,
            async signal => provider!.open(signal),
            async late => late.close()
          );
          open = { plugin, session };
          sessions.set(provider!, open);
        }
        capture = open.session.capture;
      }

      const bytes = await runStep("The capture", timeout, async signal =>
        capture({ plugin, theme, example, files, signal })
      );
      assertPng(bytes);

      return { path, bytes };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Screenshot failed for plugin "${plugin}", theme "${theme.displayName}", example "${example.id}": ${reason}\nNo files were written. Fix the capture, or set screenshots: false on "${plugin}".`,
        { cause: error }
      );
    }
  };

  const assets = await withCleanup(
    async () => {
      const rendered: ScreenshotAsset[] = [];
      for (const shot of guides.flatMap(guide => guide.shots)) {
        rendered.push(await render(shot));
      }
      return rendered;
    },
    async () => closeSessions(sessions)
  );

  const result = { ...documents };
  for (const guide of guides) {
    delete result[guide.key];
    result[guide.key] = withSection(guide);
  }

  return { documents: result, assets };
}
