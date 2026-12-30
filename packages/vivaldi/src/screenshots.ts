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
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const folder = (id: string, name: string, children: unknown[] = []) => ({
  type: "folder",
  id,
  name,
  children
});

const links = (firstId: number) =>
  ["Harbor", "Tides", "Cargo"].map((name, index) => ({
    type: "url",
    id: String(firstId + index),
    name,
    url: `https://example.com/${name}`
  }));

const BOOKMARKS = {
  version: 1,
  roots: {
    bookmark_bar: folder("1", "Bookmarks", links(10)),
    other: folder("2", "Other", [
      {
        ...folder("20", "Ships", links(21)),
        // Shows the folder on the start page.
        meta_info: { Speeddial: "true" }
      }
    ]),
    synced: folder("3", "Mobile"),
    trash: folder("4", "Trash")
  }
};

/** Version of the advertising bookmarks that Vivaldi adds to a new profile. */
async function bookmarksVersion(executablePath: string) {
  try {
    const file = join(
      dirname(await realpath(executablePath)),
      "resources/vivaldi/default-bookmarks/en-US.json"
    );

    return (JSON.parse(await readFile(file, "utf8")) as { version?: string })
      .version;
  } catch {
    // The picture then also shows those bookmarks.
    return undefined;
  }
}

/** Built-in renderer that opens generated themes in a real Vivaldi window. */
export function vivaldiScreenshots(executablePath: string): ScreenshotProvider {
  return appScreenshots({
    plugin: "vivaldi",
    app: "Vivaldi",
    scenes: [{ id: "toolbar", alt: "Tabs, toolbar and start page in Vivaldi" }],
    executablePath,
    example: "/opt/vivaldi/vivaldi-bin",
    hint: "Check that Vivaldi starts on this computer.",
    prepare: async ({ files }, root) => {
      const theme = JSON.parse(files[0]!.content) as {
        [key: string]: unknown;
        id: string;
        colorBg: string;
      };
      if (theme.backgroundImage) {
        throw new Error(
          "The built-in Vivaldi renderer cannot show themes with a background image, because you add that file yourself. Set screenshots.capture instead."
        );
      }

      const profile = join(root, "profile");
      const page = join(root, "tides.html");
      await mkdir(join(profile, "Default"), { recursive: true });
      await writeFile(page, "<title>Tides</title>");
      await writeFile(
        join(profile, "Default", "Bookmarks"),
        JSON.stringify(BOOKMARKS)
      );
      await writeFile(
        join(profile, "Default", "Preferences"),
        JSON.stringify({
          session: {
            restore_on_startup: 4,
            startup_urls: [
              "chrome://vivaldi-webui/startpage",
              pathToFileURL(page).href
            ]
          },
          vivaldi: {
            bookmarks: {
              bar: { visible: true },
              // Already added, so Vivaldi leaves them out.
              version: await bookmarksVersion(executablePath)
            },
            // Its widgets need the network.
            dashboard: { enabled: false },
            startup: {
              check_is_default: false,
              has_seen_welcome_page: true,
              show_crash_reporting_dialog: false,
              show_ffmpeg_information: false,
              show_media_available_information: false
            },
            theme: {
              // Otherwise Vivaldi picks a theme by time or system setting.
              schedule: { enabled: 0 },
              use_animation: false
            },
            themes: {
              current: theme.id,
              // Without an image, Vivaldi credits an undefined photographer.
              user: [{ ...theme, backgroundImage: "" }]
            },
            toolbars: {
              // The default without the clock.
              status: [
                "Settings",
                "SyncStatus",
                "StatusInfo",
                "CaptureImages",
                "TilingToggle",
                "PageActions",
                "Zoom"
              ]
            }
          }
        })
      );

      return {
        args: [
          `--user-data-dir=${profile}`,
          "--disable-crash-reporter",
          "--force-device-scale-factor=2",
          // No network access.
          "--host-resolver-rules=MAP * ~NOTFOUND",
          "--no-default-browser-check",
          "--no-first-run",
          "--ozone-platform=x11",
          "--password-store=basic",
          // Hides the warning about the flags above.
          "--test-type",
          "--window-position=0,0",
          "--window-size=960,600"
        ],
        // The start page loads after the window shows, and uses both.
        accents: [theme.colorWindowBg, theme.colorHighlightBg],
        background: theme.colorBg,
        // Default bookmarks and their version depend on the language.
        env: { LANG: "en_US.UTF-8", LANGUAGE: "en_US" },
        // The status bar always shows it. Other parts depend on the theme.
        share: 0.03
      };
    }
  });
}
