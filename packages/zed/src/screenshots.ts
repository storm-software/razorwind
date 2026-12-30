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
import { appScreenshots, TYPESCRIPT_SAMPLE } from "@razorwind/core/utils";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { ZedSyntaxStyle, ZedTheme } from "./types";

/** Zed also accepts an alpha channel. Drop it when it is opaque. */
const opaque = (color: unknown) =>
  String(color).replace(/^(#[\da-f]{6})ff$/i, "$1");

/** Built-in renderer that opens generated themes in a real Zed window. */
export function zedScreenshots(executablePath: string): ScreenshotProvider {
  return appScreenshots({
    plugin: "zed",
    app: "Zed",
    scenes: [{ id: "editor", alt: "TypeScript file in the Zed editor" }],
    executablePath,
    example: "~/.local/zed.app/libexec/zed-editor",
    hint: "Set screenshots.executablePath to the zed-editor program, not the zed command, and install a software Vulkan driver, such as mesa-vulkan-drivers on Ubuntu.",
    prepare: async ({ files, theme }, root) => {
      const [file] = files;
      const { themes } = JSON.parse(file!.content) as ZedTheme;
      const variant = themes.find(({ name }) => name === theme.member)!;
      const syntax = variant.style.syntax as
        Record<string, ZedSyntaxStyle | undefined> | undefined;
      const config = join(root, "config", "zed");
      const project = join(root, "harbor");
      const sample = join(project, "ships.ts");
      await mkdir(join(config, "themes"), { recursive: true });
      await mkdir(project);
      await writeFile(
        join(config, "themes", basename(file!.path)),
        file!.content
      );
      await writeFile(sample, TYPESCRIPT_SAMPLE);
      await writeFile(
        join(config, "settings.json"),
        JSON.stringify({
          auto_install_extensions: { html: false },
          auto_update: false,
          cursor_blink: false,
          disable_ai: true,
          enable_language_server: false,
          session: { trust_all_worktrees: true },
          telemetry: { diagnostics: false, metrics: false },
          theme: variant.name,
          title_bar: { show_sign_in: false }
        })
      );

      return {
        args: [project, sample],
        // Zed colors the code after it shows the text.
        accents: [syntax?.keyword?.color, syntax?.string?.color].map(opaque),
        background: opaque(variant.style["editor.background"]),
        env: {
          GPUI_X11_SCALE_FACTOR: "2",
          // Set it when the driver is not in a standard folder, as on NixOS.
          VK_DRIVER_FILES: process.env.VK_DRIVER_FILES,
          ZED_ALLOW_EMULATED_GPU: "1",
          ZED_WINDOW_POSITION: "0,0",
          ZED_WINDOW_SIZE: "960,600"
        }
      };
    }
  });
}
