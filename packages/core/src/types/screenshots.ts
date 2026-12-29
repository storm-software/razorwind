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

/** One scene to capture for every mapped theme. */
export interface ScreenshotExample {
  /** File name stem. Letters, digits, `-`, and `_`. */
  id: string;
  /** Alternative text for the image in the guide. */
  alt: string;
}

/** Finalized text output, as it will be written to disk. */
export interface ScreenshotFile {
  readonly path: string;
  readonly content: string;
}

export interface ScreenshotTheme {
  /** Directory name used for this theme's images. */
  readonly id: string;
  readonly displayName: string;
  /** Key of the theme inside its file, when one file holds several themes. */
  readonly member?: string;
}

export interface ScreenshotCaptureContext {
  /** Plugin name, such as `shiki`. */
  readonly plugin: string;
  readonly theme: ScreenshotTheme;
  readonly example: Readonly<ScreenshotExample>;
  /** The theme file, followed by any files needed to load it. */
  readonly files: readonly ScreenshotFile[];
  /** Aborted when the capture exceeds {@link ScreenshotOptions.timeout}. */
  readonly signal: AbortSignal;
}

/** Render one example with the generated theme and return PNG bytes. */
export type ScreenshotCapture = (
  context: ScreenshotCaptureContext
) => Promise<Uint8Array>;

export interface ScreenshotOptions {
  /**
   * Image directory, relative to the installation guide.
   *
   * @defaultValue `"screenshots"`
   */
  directory?: string;
  /**
   * Scenes to capture. Pass the id of a built-in scene, or `{ id, alt }` to set the alternative text or describe a scene of your own. Defaults to the plugin's first built-in scene.
   */
  examples?: ReadonlyArray<string | ScreenshotExample>;
  /**
   * Replace the plugin's built-in renderer. Runs as trusted code, and is
   * required for plugins without one.
   */
  capture?: ScreenshotCapture;
  /**
   * Add a Screenshots section to the guide. Set `false` to only write files.
   *
   * @defaultValue `true`
   */
  includeInGuide?: boolean;
  /**
   * Time limit for each capture, in milliseconds. Starting the built-in renderer has the same limit.
   *
   * @defaultValue `30000`
   */
  timeout?: number;
}

/** A plugin's built-in renderer. */
export interface ScreenshotProvider {
  /** Supported scenes. The first one is used when no examples are selected. */
  scenes: readonly ScreenshotExample[];
  /**
   * Start shared resources. Called at most once per run, and always closed.
   *
   * `signal` aborts when startup exceeds {@link ScreenshotOptions.timeout}. A session that arrives after that is closed without being used.
   */
  open: (signal: AbortSignal) => Promise<ScreenshotSession>;
}

/** Resources a {@link ScreenshotProvider} shares between captures. */
export interface ScreenshotSession {
  capture: ScreenshotCapture;
  close: () => Promise<void>;
}

/** A mapped theme and the documents that carry it. */
export interface ScreenshotThemeSource {
  displayName: string;
  /** Keys in the plugin's document record. The theme file comes first. */
  documents: readonly [string, ...string[]];
  /**
   * Directory name for this theme's images. Set it when theme files share a name, such as `<theme>/manifest.json`.
   *
   * @defaultValue `member`, or the theme file's name without its extension
   */
  id?: string;
  /** Key of the theme inside its file, when one file holds several themes. */
  member?: string;
}

/** Pending work stored on a guide's `meta.data.screenshots`. */
export interface ScreenshotRequest {
  plugin: string;
  /** Identifies one `generate` call, so other passes cannot match its files. */
  scope: symbol;
  directory: string;
  examples: readonly ScreenshotExample[];
  includeInGuide: boolean;
  timeout: number;
  capture?: ScreenshotCapture;
  provider?: ScreenshotProvider;
  themes: readonly ScreenshotThemeSource[];
}

/** A binary file to write next to the generated documents. */
export interface ScreenshotAsset {
  path: string;
  bytes: Uint8Array;
}
