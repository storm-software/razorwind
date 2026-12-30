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
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Chrome's ID for an unpacked extension: a hash of its path in letters a-p. */
const extensionId = (path: string) =>
  createHash("sha256")
    .update(path)
    .digest("hex")
    .slice(0, 32)
    .replaceAll(/./g, digit =>
      String.fromCodePoint(97 + Number.parseInt(digit, 16))
    );

const folder = (id: string, name: string, children: unknown[] = []) => ({
  type: "folder",
  id,
  name,
  children
});

const toHex = (color: number[]) =>
  `#${color.map(channel => channel.toString(16).padStart(2, "0")).join("")}`;

const BOOKMARKS = {
  version: 1,
  roots: {
    bookmark_bar: folder(
      "1",
      "Bookmarks",
      ["Harbor", "Tides", "Cargo"].map((name, index) => ({
        type: "url",
        id: String(index + 4),
        name,
        url: `https://example.com/${name}`
      }))
    ),
    other: folder("2", "Other"),
    synced: folder("3", "Mobile")
  }
};

/** Built-in renderer that opens generated themes in a real Chrome window. */
export function chromeScreenshots(executablePath: string): ScreenshotProvider {
  return appScreenshots({
    plugin: "chrome",
    app: "Chrome",
    scenes: [{ id: "toolbar", alt: "Tabs and toolbar in Google Chrome" }],
    executablePath,
    example: "chrome-linux64/chrome",
    hint: "Check that Chrome for Testing starts on this computer.",
    prepare: async ({ files }, root) => {
      const { stdout } = await run(executablePath, ["--version"], {
        env: { PATH: process.env.PATH, HOME: root }
      });
      if (/^Google Chrome (?!for Testing)/.test(stdout)) {
        throw new Error(
          `@razorwind/chrome screenshots.executablePath "${executablePath}" is the regular Google Chrome, which cannot load a theme at startup. Install Chrome for Testing, for example with "npx playwright install chromium", and use its program.`
        );
      }

      const manifest = JSON.parse(files[0]!.content) as {
        icons?: unknown;
        theme: {
          colors: Record<string, [number, number, number]>;
          images?: unknown;
        };
      };
      const { colors, images } = manifest.theme;
      if (images) {
        throw new Error(
          "The built-in Chrome renderer cannot show themes with images, because you add those files yourself. Set screenshots.capture instead."
        );
      }
      const visible = colors.frame ?? colors.toolbar;
      if (!visible) {
        throw new Error(
          "The built-in Chrome renderer checks for the theme's frame or toolbar color, but the theme sets neither."
        );
      }
      // Those files do not exist either, and are not visible in the window.
      delete manifest.icons;

      const theme = join(root, "theme");
      const profile = join(root, "profile");
      const page = join(root, "ships.html");
      await mkdir(theme);
      await mkdir(join(profile, "Default"), { recursive: true });
      await writeFile(join(theme, "manifest.json"), JSON.stringify(manifest));
      await writeFile(page, "<title>Ships</title>");
      await writeFile(
        join(profile, "Default", "Bookmarks"),
        JSON.stringify(BOOKMARKS)
      );
      await writeFile(
        join(profile, "Default", "Preferences"),
        JSON.stringify({
          bookmark_bar: { show_on_all_tabs: true },
          // Already selected, so Chrome does not announce a new theme.
          extensions: { theme: { id: extensionId(theme) } },
          // Chrome ignores chrome:// addresses on the command line.
          session: {
            restore_on_startup: 4,
            startup_urls: ["chrome://newtab/", pathToFileURL(page).href]
          }
        })
      );
      // A blinking cursor would keep the picture from ever standing still.
      for (const version of ["gtk-3.0", "gtk-4.0"]) {
        await mkdir(join(root, "config", version), { recursive: true });
        await writeFile(
          join(root, "config", version, "settings.ini"),
          "[Settings]\ngtk-cursor-blink=0\n"
        );
      }

      return {
        args: [
          `--user-data-dir=${profile}`,
          `--load-extension=${theme}`,
          "--allow-browser-signin=false",
          "--disable-crash-reporter",
          "--disable-infobars",
          "--force-device-scale-factor=2",
          "--hide-scrollbars",
          // No network access.
          "--host-resolver-rules=MAP * ~NOTFOUND",
          "--no-default-browser-check",
          "--no-first-run",
          "--ozone-platform=x11",
          // Hides the warning about the flags above.
          "--test-type",
          "--window-position=0,0",
          "--window-size=960,600"
        ],
        // The new tab page loads after the window shows.
        accents: colors.ntp_background ? [toHex(colors.ntp_background)] : [],
        background: toHex(visible),
        // Only the space beside the tabs shows the frame.
        share: 0.03
      };
    }
  });
}
