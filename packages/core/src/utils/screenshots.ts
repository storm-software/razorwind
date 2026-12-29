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
import { posix, win32 } from "node:path";
import type {
  ScreenshotCaptureContext,
  ScreenshotExample,
  ScreenshotOptions,
  ScreenshotProvider,
  ScreenshotRequest,
  ScreenshotThemeSource
} from "../types/screenshots";

function resolveDirectory(plugin: string, directory: string): string {
  const normalized = posix.normalize(String(directory)).replace(/\/$/, "");
  if (
    normalized === "." ||
    typeof directory !== "string" ||
    !directory.trim() ||
    posix.isAbsolute(directory) ||
    win32.isAbsolute(directory) ||
    // eslint-disable-next-line no-control-regex
    /[\\:\u0000-\u001F]/.test(directory) ||
    directory.split("/").includes("..")
  ) {
    throw new Error(
      `@razorwind/${plugin} screenshots.directory must be a relative path to a folder inside the guide's directory, using forward slashes. Received ${JSON.stringify(directory)}.`
    );
  }

  return normalized;
}

function resolveExamples(
  plugin: string,
  options: ScreenshotOptions,
  provider: ScreenshotProvider | undefined
): readonly ScreenshotExample[] {
  if (!options.capture && !provider) {
    throw new Error(
      `@razorwind/${plugin} has no built-in screenshot renderer. Set screenshots.capture to a function that returns PNG bytes.`
    );
  }

  const scenes = provider?.scenes ?? [];
  const unknownScene = (id: string) =>
    new Error(
      `@razorwind/${plugin} has no built-in screenshot scene "${id}". Use ${scenes.map(scene => `"${scene.id}"`).join(" or ")}, or set screenshots.capture and pass { id, alt }.`
    );
  const examples = (options.examples ?? scenes.slice(0, 1)).map(example => {
    if (typeof example !== "string") {
      return example;
    }
    const scene = scenes.find(({ id }) => id === example);
    if (scene) {
      return scene;
    }
    throw scenes.length > 0
      ? unknownScene(example)
      : new Error(
          `@razorwind/${plugin} screenshot example "${example}" needs alt text. Pass { id, alt }, because this plugin has no built-in scenes.`
        );
  });
  if (examples.length === 0) {
    throw new Error(
      `@razorwind/${plugin} screenshots.examples must list at least one example. Set screenshots: false to turn screenshots off.`
    );
  }

  const ids = new Set<string>();
  for (const { id, alt } of examples) {
    if (typeof id !== "string" || !/^[a-z\d][\w-]*$/i.test(id)) {
      throw new Error(
        `@razorwind/${plugin} screenshot example id ${JSON.stringify(id)} must use only letters, digits, "-", and "_".`
      );
    }
    if (typeof alt !== "string" || !alt.trim()) {
      throw new Error(
        `@razorwind/${plugin} screenshot example "${id}" needs alt text.`
      );
    }
    if (ids.has(id.toLowerCase())) {
      throw new Error(
        `@razorwind/${plugin} screenshot example "${id}" is listed more than once.`
      );
    }
    ids.add(id.toLowerCase());

    if (!options.capture && !scenes.some(scene => scene.id === id)) {
      throw unknownScene(id);
    }
  }

  return examples;
}

/**
 * Ask for screenshots of the themes in one `generate` result.
 *
 * Validates the options and tags the guide and theme documents. Nothing is
 * rendered until `materializeScreenshots` runs in the output hook, once paths
 * and formatting are final. Does nothing when `screenshots` is off.
 *
 * @returns The image directory relative to the guide, or `undefined` when off.
 */
export function requestScreenshots(
  documents: Record<string, GeneratedDocument>,
  request: {
    plugin: string;
    screenshots: boolean | ScreenshotOptions | undefined;
    /** Key of the installation guide in `documents`. */
    guide: string;
    themes: readonly ScreenshotThemeSource[];
    provider?: ScreenshotProvider;
  }
): string | undefined {
  const { plugin, screenshots, guide, themes, provider } = request;
  if (!screenshots) {
    return undefined;
  }

  const options = screenshots === true ? {} : screenshots;
  const { timeout = 30_000 } = options;
  // Larger delays overflow setTimeout and fire immediately.
  if (!(timeout > 0 && timeout <= 2 ** 31 - 1)) {
    throw new Error(
      `@razorwind/${plugin} screenshots.timeout must be a positive number of milliseconds.`
    );
  }

  if (themes.length === 0) {
    throw new Error(
      `@razorwind/${plugin} has no themes to capture. Return at least one theme from mapTheme, or set screenshots: false.`
    );
  }

  const directory = resolveDirectory(
    plugin,
    options.directory ?? "screenshots"
  );
  const scope = Symbol(plugin);
  const tag = (key: string, data: Record<string, unknown>) => {
    const document = documents[key];
    if (!document) {
      throw new Error(
        `@razorwind/${plugin} requested screenshots for missing document "${key}".`
      );
    }
    documents[key] = {
      ...document,
      meta: {
        ...document.meta,
        data: { ...document.meta?.data, ...data }
      }
    };
  };

  // Arrays, because `defu` concatenates them when two plugins write the same
  // path. That keeps the conflict visible to `materializeScreenshots`.
  for (const id of new Set(themes.flatMap(theme => theme.documents))) {
    tag(id, { screenshotSource: [{ scope, id }] });
  }
  tag(guide, {
    screenshots: [
      {
        plugin,
        scope,
        directory,
        examples: resolveExamples(plugin, options, provider),
        includeInGuide: options.includeInGuide ?? true,
        timeout,
        capture: options.capture,
        provider,
        themes
      } satisfies ScreenshotRequest
    ]
  });

  return directory;
}

/**
 * Run `work`, then `cleanup`, whether or not `work` succeeds.
 *
 * Unlike `finally`, a failed cleanup never hides the error from `work`.
 */
export async function withCleanup<T>(
  work: () => Promise<T>,
  cleanup: () => Promise<unknown>
): Promise<T> {
  let result: T;
  try {
    result = await work();
  } catch (error) {
    await cleanup().catch((cleanupError: unknown) => {
      const text = (value: unknown) =>
        value instanceof Error ? value.message : String(value);
      throw new Error(
        `${text(error)}\nCleanup also failed: ${text(cleanupError)}`,
        { cause: error }
      );
    });
    throw error;
  }
  await cleanup();

  return result;
}

/** The parts of a Playwright browser that {@link browserScreenshots} uses. */
interface ScreenshotBrowser<TPage> {
  newContext: (options: {
    deviceScaleFactor: number;
    offline: boolean;
    reducedMotion: "reduce";
    viewport: { width: number; height: number };
  }) => Promise<{
    newPage: () => Promise<TPage>;
    close: () => Promise<void>;
  }>;
  close: () => Promise<void>;
}

/**
 * Build a provider that renders each scene on an offline page in headless
 * Chromium.
 *
 * The plugin loads Playwright itself, so core does not depend on it. One
 * browser is shared per run, and every capture gets its own context.
 */
export function browserScreenshots<TPage, TAssets>(options: {
  scenes: readonly ScreenshotExample[];
  /** Optional packages that `load` imports, for the error message. */
  packages: readonly string[];
  viewport: { width: number; height: number };
  load: () => Promise<
    TAssets & {
      chromium: {
        launch: (options: {
          args: string[];
        }) => Promise<ScreenshotBrowser<TPage>>;
      };
    }
  >;
  /** Draw the scene and return its PNG. Throw if the theme is not active. */
  render: (
    page: TPage,
    context: ScreenshotCaptureContext,
    assets: TAssets
  ) => Promise<Uint8Array>;
}): ScreenshotProvider {
  const { scenes, packages, viewport, load, render } = options;

  return {
    scenes,
    open: async signal => {
      const assets = await load().catch((error: unknown) => {
        throw new Error(
          `The built-in renderer needs optional packages. Install them with "npm install -D ${packages.join(" ")}", or set screenshots.capture. ${String(error)}`,
          { cause: error }
        );
      });
      signal.throwIfAborted();
      const browser = await assets.chromium
        .launch({ args: ["--font-render-hinting=none"] })
        .catch((error: unknown) => {
          throw new Error(
            `Headless Chromium did not start. Install it with "npx playwright-core install --only-shell chromium". ${String(error)}`,
            { cause: error }
          );
        });

      return {
        capture: async context => {
          const session = await browser.newContext({
            deviceScaleFactor: 2,
            offline: true,
            reducedMotion: "reduce",
            viewport
          });
          let closing: Promise<void> | undefined;
          const close = async () => (closing ??= session.close());
          // Closing the context makes any pending page call reject.
          const abort = () => {
            close().catch(() => undefined);
          };
          context.signal.addEventListener("abort", abort);

          return withCleanup(async () => {
            context.signal.throwIfAborted();
            return render(await session.newPage(), context, assets);
          }, close).finally(() => {
            context.signal.removeEventListener("abort", abort);
          });
        },
        close: async () => browser.close()
      };
    }
  };
}

/**
 * Run `work`, and reject at once if a script on the page throws.
 *
 * Without it, a broken scene only fails when the capture times out.
 */
export async function failOnPageError<T>(
  page: {
    on: (event: "pageerror", listener: (error: Error) => void) => unknown;
  },
  work: () => Promise<T>
): Promise<T> {
  const failed = new Promise<never>((_, reject) => {
    page.on("pageerror", reject);
  });

  return Promise.race([work(), failed]);
}
