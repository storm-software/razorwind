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
import { terminalScreenshots } from "@razorwind/core/utils";
import { writeFile } from "node:fs/promises";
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
  return terminalScreenshots({
    plugin: "ghostty",
    scenes: [{ id: "palette", alt: "ANSI colors in the Ghostty terminal" }],
    executablePath,
    prepare: async ({ files }, root) => {
      const script = join(root, "palette.sh");
      await writeFile(join(root, "palette.txt"), PALETTE);
      // The second `cat` keeps the window open until Ghostty is stopped.
      await writeFile(
        script,
        'cat "$HOME/palette.txt"\n: > "$HOME/ready"\nexec cat\n'
      );

      return { theme: files[0]!.content, command: ["/bin/sh", script] };
    }
  });
}
