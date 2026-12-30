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

import type { ScreenshotProvider } from "@razorwind/core";
import { appScreenshots } from "@razorwind/core/utils";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const COLORS = [
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "magenta",
  "cyan",
  "white"
];

/** Print each color in `COLORS` with the SGR code `first` plus its index. */
const row = (first: number, texts: string[]) =>
  `${texts.map((text, index) => `\u001B[${first + index}m${text.padEnd(8)}`).join("")}\u001B[0m\n`;
const blank = COLORS.map(() => "");

/** Every ANSI color as text and as a swatch, normal then bright. */
const PALETTE = [
  "\u001B[?25l\u001B[1mShips docked in each harbor\u001B[0m\n",
  "Default text on the default background\n\n",
  row(30, COLORS),
  row(40, blank).repeat(3),
  "\n",
  row(90, COLORS),
  row(100, blank).repeat(3)
].join("");

/** Built-in renderer that opens generated themes in a real Ghostty window. */
export function ghosttyScreenshots(executablePath: string): ScreenshotProvider {
  return appScreenshots({
    plugin: "ghostty",
    app: "Ghostty",
    scenes: [{ id: "palette", alt: "ANSI colors in the Ghostty terminal" }],
    executablePath,
    example: "/usr/bin/ghostty",
    hint: "Ghostty needs OpenGL, so install Mesa's software driver, such as libgl1-mesa-dri on Ubuntu.",
    prepare: async ({ files }, root) => {
      const { content } = files[0]!;
      const config = join(root, "config", "ghostty");
      const script = join(root, "palette.sh");
      await mkdir(join(config, "themes"), { recursive: true });
      await writeFile(join(config, "themes", "preview"), content);
      await writeFile(join(root, "palette.txt"), PALETTE);
      // The second `cat` keeps the window open until Ghostty is stopped.
      await writeFile(script, 'cat "$HOME/palette.txt"\nexec cat\n');
      // Overrides the same keys in the theme.
      await writeFile(
        join(config, "config"),
        [
          "theme = preview",
          "auto-update = off",
          "background-opacity = 1",
          "font-size = 16",
          "gtk-single-instance = false",
          "linux-cgroup = never",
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
        args: ["-e", "/bin/sh", script],
        // The last value wins when a theme sets the background twice.
        background: String(
          [...content.matchAll(/^background = (.+)$/gm)].at(-1)?.[1]
        ),
        env: {
          GDK_BACKEND: "x11",
          GDK_SCALE: "2",
          LIBGL_ALWAYS_SOFTWARE: "1",
          // Set it when Mesa is not in a standard folder, as on NixOS.
          __EGL_VENDOR_LIBRARY_FILENAMES:
            process.env.__EGL_VENDOR_LIBRARY_FILENAMES
        }
      };
    }
  });
}
