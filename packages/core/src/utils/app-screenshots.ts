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

import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { crc32, deflateSync } from "node:zlib";
import type {
  ScreenshotCaptureContext,
  ScreenshotExample,
  ScreenshotProvider
} from "../types/screenshots";
import {
  checkExecutable,
  isolatedEnvironment,
  killApp,
  openDisplay
} from "./installed-app";
import { withCleanup } from "./screenshots";

/** Pixels to drop on every side, because some windows miss the edge by one. */
const EDGE = 2;

interface Frame {
  width: number;
  height: number;
  /** One `0xRRGGBB` value per pixel, row by row. */
  pixels: Uint32Array;
}

/**
 * Decode the X Window Dump that Xvfb keeps up to date with `-fbdir`.
 *
 * Only reads the 24-bit little-endian layout that {@link openDisplay} asks for.
 */
export function readFrame(dump: Uint8Array): Frame {
  const header = new DataView(dump.buffer, dump.byteOffset, dump.byteLength);
  const field = (index: number) => header.getUint32(index * 4);
  const [width, height, bitsPerPixel, bytesPerLine] = [4, 5, 11, 12].map(
    field
  ) as [number, number, number, number];
  if (bitsPerPixel !== 32 || bytesPerLine !== width * 4) {
    throw new Error("Xvfb wrote its picture in an unknown format.");
  }
  // The header is followed by a color table with 12 bytes per entry.
  const start = field(0) + field(19) * 12;
  // Copied, because `Buffer.slice` would share memory with the header.
  const pixels = new Uint32Array(
    new Uint8Array(dump.subarray(start, start + width * height * 4)).buffer
  ).map(pixel => pixel & 0xffffff);

  return { width, height, pixels };
}

/** Encode a frame as PNG, without its outermost pixels. */
export function encodePng(frame: Frame, edge = EDGE): Uint8Array {
  const width = frame.width - edge * 2;
  const height = frame.height - edge * 2;
  // Each row starts with a zero, which means "no filter".
  const rows = Buffer.alloc((width * 3 + 1) * height);
  let offset = 0;
  for (let y = edge; y < height + edge; y++) {
    offset++;
    for (let x = edge; x < width + edge; x++) {
      offset = rows.writeUIntBE(frame.pixels[y * frame.width + x]!, offset, 3);
    }
  }
  const chunk = (type: string, data: Uint8Array) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const bytes = Buffer.alloc(body.length + 8);
    bytes.writeUInt32BE(data.length);
    body.copy(bytes, 4);
    bytes.writeUInt32BE(crc32(body), body.length + 4);

    return bytes;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  // 8 bits per channel, RGB.
  header.set([8, 2], 8);

  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", new Uint8Array())
  ]);
}

export interface AppLaunch {
  args: readonly string[];
  /** Solid theme color, as `#rrggbb`, that must fill part of the window. */
  background: string;
  /**
   * How much of the window it must fill at least.
   *
   * @defaultValue `0.1`
   */
  share?: number;
  /**
   * Theme colors that appear later than the background, such as code colors.
   *
   * The picture waits for them, but is still taken when one never shows. Values other than `#rrggbb` are ignored.
   */
  accents?: unknown[];
  cwd?: string;
  /** File that the app creates when the scene is complete. */
  ready?: string;
  /** Finish the setup in the running app. The picture waits for it. */
  setup?: (signal: AbortSignal) => Promise<void>;
  /** Added to a minimal environment whose home folder is `root`. */
  env?: Record<string, string | undefined>;
}

/**
 * Build a provider that opens an installed Linux app on a private display with
 * a temporary home folder, and saves what the display shows.
 *
 * The app must fill the display, which is 1920 by 1200 pixels.
 */
export function appScreenshots(options: {
  /** Short plugin name, such as `zed`. */
  plugin: string;
  /** Name of the app in messages, such as `Zed`. */
  app: string;
  scenes: readonly ScreenshotExample[];
  /** Program that the user set. */
  executablePath: string;
  /** Name of the screenshot option that holds it. */
  option?: string;
  /** Usual path of the program on Linux, for the error message. */
  example: string;
  /** What to check when the app closes too early. */
  hint: string;
  /** Write the theme and settings below `root`, and describe the launch. */
  prepare: (
    context: ScreenshotCaptureContext,
    root: string
  ) => Promise<AppLaunch>;
}): ScreenshotProvider {
  const { app, example, executablePath, hint, plugin, prepare, scenes } =
    options;

  return {
    scenes,
    open: async () => {
      if (process.platform !== "linux") {
        throw new Error(
          `The built-in ${app} renderer only works on Linux. Set screenshots.capture instead.`
        );
      }
      const program = await checkExecutable(
        plugin,
        executablePath,
        example,
        options.option
      );

      return {
        close: async () => undefined,
        capture: async context => {
          const { signal } = context;
          const root = await mkdtemp(join(tmpdir(), `razorwind-${plugin}-`));
          let display: Awaited<ReturnType<typeof openDisplay>> | undefined;
          let pid: number | undefined;
          const abort = () => killApp(pid);
          signal.addEventListener("abort", abort);
          const finished = new AbortController();

          return withCleanup(
            async () => {
              const {
                accents = [],
                args,
                background,
                cwd,
                env,
                ready,
                setup,
                share = 0.1
              } = await prepare(context, root);
              if (!/^#[\da-f]{6}$/i.test(background)) {
                throw new Error(
                  `The built-in ${app} renderer checks for the theme's background, which must be a solid color such as #0d1b2a. Received ${JSON.stringify(background)}.`
                );
              }
              const color = Number.parseInt(background.slice(1), 16);
              const late = accents
                .filter(accent => /^#[\da-f]{6}$/i.test(String(accent)))
                .map(accent => Number.parseInt(String(accent).slice(1), 16));

              const frames = join(root, "display");
              await mkdir(frames);
              display = await openDisplay(signal, frames);
              signal.throwIfAborted();
              const child = spawn(program, args, {
                cwd,
                detached: true,
                env: {
                  ...isolatedEnvironment(root, display.name),
                  // Without an address, GTK starts a bus that outlives the app.
                  DBUS_SESSION_BUS_ADDRESS: `unix:path=${join(root, "no-bus")}`,
                  ...env
                },
                stdio: ["ignore", "pipe", "pipe"]
              });
              ({ pid } = child);
              let log = "";
              let closed = false;
              const record = (chunk: unknown) => {
                log = `${log}${String(chunk)}`.slice(-2000);
              };
              child.stdout.on("data", record);
              child.stderr.on("data", record);
              child.once("error", record);
              child.once("close", () => {
                closed = true;
              });

              let pending = Boolean(setup);
              let failure: unknown;
              setup?.(AbortSignal.any([signal, finished.signal])).then(
                () => {
                  pending = false;
                },
                (error: unknown) => {
                  failure = error;
                }
              );

              // Wait until the theme shows and nothing has moved for a second.
              // A slow app can pause before the accents, so give those ten seconds.
              let previous: Buffer | undefined;
              for (let unchanged = 0; ;) {
                await sleep(250, undefined, { signal });
                if (closed || child.exitCode !== null) {
                  throw new Error(
                    `${app} closed before it showed the theme. ${hint} ${log.trim()}`
                  );
                }
                if (failure) {
                  throw failure;
                }
                if (pending || (ready && !existsSync(ready))) {
                  continue;
                }
                const dump = await readFile(join(frames, "Xvfb_screen0"));
                unchanged = previous?.equals(dump) ? unchanged + 1 : 0;
                previous = dump;
                if (unchanged >= 4) {
                  const frame = readFrame(dump);
                  const themed = frame.pixels.reduce(
                    (count, pixel) => (pixel === color ? count + 1 : count),
                    0
                  );
                  if (
                    themed > frame.pixels.length * share &&
                    (unchanged >= 40 ||
                      late.every(accent => frame.pixels.includes(accent)))
                  ) {
                    return encodePng(frame);
                  }
                }
              }
            },
            async () => {
              signal.removeEventListener("abort", abort);
              finished.abort();
              killApp(pid);
              await display?.close();
              await rm(root, { recursive: true, force: true, maxRetries: 5 });
            }
          );
        }
      };
    }
  };
}
