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
import { join } from "node:path";
import type {
  ScreenshotCaptureContext,
  ScreenshotExample,
  ScreenshotProvider
} from "../types/screenshots";
import { appScreenshots } from "./app-screenshots";

/** Colors for programs that do not set a terminal background. */
const DEFAULT_THEME = "background = #1e1e2e\nforeground = #cdd6f4\n";

export interface TerminalScene {
  /**
   * Ghostty theme file. Needs a `background` line such as `#0d1b2a`.
   *
   * @defaultValue A dark background with light text
   */
  theme?: string;
  /** @defaultValue `16` */
  fontSize?: number;
  /**
   * Program to run and its arguments. It must create the file
   * `$HOME/ready` when the scene is complete, and then keep running.
   */
  command: readonly string[];
  cwd?: string;
  env?: Record<string, string | undefined>;
}

/**
 * Build a provider that runs a command in a real Ghostty window. Linux only.
 *
 * `prepare` writes the files that the command needs below `root`, which is
 * also the command's home folder.
 */
export function terminalScreenshots(options: {
  /** Short plugin name, such as `zsh`. */
  plugin: string;
  scenes: readonly ScreenshotExample[];
  /** Ghostty program that the user set. */
  executablePath: string;
  /** Name of the screenshot option that holds it. */
  option?: string;
  prepare: (
    context: ScreenshotCaptureContext,
    root: string
  ) => Promise<TerminalScene>;
}): ScreenshotProvider {
  const { prepare, ...rest } = options;

  return appScreenshots({
    ...rest,
    app: "Ghostty",
    example: "/usr/bin/ghostty",
    hint: "Ghostty needs OpenGL, so install Mesa's software driver, such as libgl1-mesa-dri on Ubuntu.",
    prepare: async (context, root) => {
      const {
        command,
        cwd,
        env,
        fontSize = 16,
        theme = DEFAULT_THEME
      } = await prepare(context, root);
      const config = join(root, "config", "ghostty");
      await mkdir(join(config, "themes"), { recursive: true });
      await writeFile(join(config, "themes", "preview"), theme);
      // Overrides the same keys in the theme.
      await writeFile(
        join(config, "config"),
        [
          "theme = preview",
          "auto-update = off",
          "background-opacity = 1",
          "cursor-style-blink = false",
          `font-size = ${fontSize}`,
          "gtk-single-instance = false",
          "linux-cgroup = never",
          "shell-integration = none",
          "window-decoration = none",
          // In cells. More than fits, so the window fills the display.
          "window-height = 100",
          "window-width = 300",
          "window-padding-x = 24",
          "window-padding-y = 24",
          ""
        ].join("\n")
      );

      return {
        args: ["-e", ...command],
        // The last value wins when a theme sets the background twice.
        background: String(
          [...theme.matchAll(/^background = (.+)$/gm)].at(-1)?.[1]
        ),
        cwd,
        ready: join(root, "ready"),
        env: {
          GDK_BACKEND: "x11",
          GDK_SCALE: "2",
          LIBGL_ALWAYS_SOFTWARE: "1",
          // Set it when Mesa is not in a standard folder, as on NixOS.
          __EGL_VENDOR_LIBRARY_FILENAMES:
            process.env.__EGL_VENDOR_LIBRARY_FILENAMES,
          ...env
        }
      };
    }
  });
}
