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
import { Buffer } from "node:buffer";
import { once } from "node:events";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const MESSAGES = [
  ["Harbor", "Ships docked today"],
  ["Tides", "High tide at noon"],
  ["Cargo", "Crates ready for pickup"]
] as const;

/** Sample inbox in the mbox format, with one message per day. */
const INBOX = MESSAGES.map(([from, subject], index) => {
  const day = `0${index + 5}`;

  return [
    `From - Mon Jan ${day} 09:00:00 2026`,
    `From: ${from} <${from.toLowerCase()}@example.com>`,
    "To: You <you@example.com>",
    `Subject: ${subject}`,
    `Date: ${day} Jan 2026 09:00:00 +0000`,
    `Message-ID: <${day}@example.com>`,
    "",
    "",
    ""
  ].join("\r\n");
}).join("");

const PREFERENCES = {
  // One local mailbox without an account.
  "mail.account.account1.server": "server1",
  "mail.accountmanager.accounts": "account1",
  "mail.accountmanager.localfoldersserver": "server1",
  "mail.server.server1.directory-rel": "[ProfD]Mail/Local Folders",
  "mail.server.server1.hostname": "Local Folders",
  "mail.server.server1.name": "Harbor",
  "mail.server.server1.type": "none",
  "mail.server.server1.userName": "nobody",
  // No network access.
  "network.proxy.http": "127.0.0.1",
  "network.proxy.http_port": 1,
  "network.proxy.ssl": "127.0.0.1",
  "network.proxy.ssl_port": 1,
  "network.proxy.type": 1,
  "offline.startup_state": 3,
  // No notices, updates or reports.
  "app.donation.eoy.version.viewed": 999,
  "app.update.enabled": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "mail.inappnotifications.enabled": false,
  "mail.provider.suppress_dialog_on_startup": true,
  "mail.rights.override": true,
  "mail.shell.checkDefaultClient": false,
  "mail.spotlight.firstRunDone": true,
  "mail.tabs.autoHide": false,
  "mailnews.start_page.enabled": false,
  "layout.css.devPixelsPerPx": "2",
  // Pick any free port and write it to the profile.
  "marionette.port": 0,
  "ui.caretBlinkTime": 0,
  "ui.prefersReducedMotion": 1
};

const WINDOW = {
  "chrome://messenger/content/messenger.xhtml": {
    messengerWindow: {
      screenX: "0",
      screenY: "0",
      width: "960",
      height: "600",
      sizemode: "normal"
    }
  }
};

/** Opens the inbox. */
const SESSION = {
  rev: 0,
  windows: [
    {
      type: "3pane",
      tabs: {
        rev: 0,
        selectedIndex: 0,
        tabs: [
          {
            mode: "mail3PaneTab",
            state: {
              firstTab: true,
              folderPaneVisible: true,
              folderURI: "mailbox://nobody@Local%20Folders/Inbox",
              messagePaneVisible: false
            },
            ext: {}
          }
        ]
      }
    }
  ]
};

/**
 * Install a theme with Marionette, the remote control built into Thunderbird.
 *
 * Thunderbird leaves themes that it finds in a profile switched off.
 */
async function installTheme(
  profile: string,
  theme: string,
  signal: AbortSignal
) {
  let port = 0;
  while (!port) {
    await sleep(100, undefined, { signal });
    port = Number(
      await readFile(join(profile, "MarionetteActivePort"), "utf8").catch(
        () => 0
      )
    );
  }

  const socket = createConnection({ host: "127.0.0.1", port, signal });
  try {
    // Every message is JSON after its length in bytes, such as `2:{}`.
    let received = Buffer.alloc(0);
    const receive = async (): Promise<unknown> => {
      for (;;) {
        const colon = received.indexOf(":");
        const end = colon + 1 + Number(received.toString("utf8", 0, colon));
        if (colon > 0 && received.length >= end) {
          const message = received.toString("utf8", colon + 1, end);
          received = received.subarray(end);

          return JSON.parse(message);
        }
        const [chunk] = (await once(socket, "data", { signal })) as [Buffer];
        received = Buffer.concat([received, chunk]);
      }
    };
    const send = async (id: number, command: string, parameters: object) => {
      const message = JSON.stringify([0, id, command, parameters]);
      socket.write(`${Buffer.byteLength(message)}:${message}`);
      const [, , error] = (await receive()) as [
        number,
        number,
        { message: string } | null
      ];
      if (error) {
        throw new Error(
          `Thunderbird did not install the theme. ${error.message}`
        );
      }
    };

    // Greets first.
    await receive();
    await send(1, "WebDriver:NewSession", {});
    await send(2, "Addon:Install", { path: theme, temporary: true });
  } finally {
    socket.destroy();
  }
}

/** Generated colors look like `rgb(13, 27, 42)`. */
const toHex = (color: string) =>
  `#${(color.match(/\d+/g) ?? []).map(channel => Number(channel).toString(16).padStart(2, "0")).join("")}`;

/** Built-in renderer that opens generated themes in a real Thunderbird window. */
export function thunderbirdScreenshots(
  executablePath: string
): ScreenshotProvider {
  return appScreenshots({
    plugin: "thunderbird",
    app: "Thunderbird",
    scenes: [{ id: "mail", alt: "Sample inbox in Thunderbird" }],
    executablePath,
    example: "/usr/lib/thunderbird/thunderbird",
    hint: "Check that Thunderbird starts on this computer.",
    prepare: async ({ files }, root) => {
      const manifest = JSON.parse(files[0]!.content) as {
        icons?: unknown;
        theme: { colors: Record<string, string> };
      };
      const { colors } = manifest.theme;
      const visible = colors.frame ?? colors.toolbar;
      if (!visible) {
        throw new Error(
          "The built-in Thunderbird renderer checks for the theme's frame or toolbar color, but the theme sets neither."
        );
      }
      // You add those files yourself, and they are not visible in the window.
      delete manifest.icons;

      const theme = join(root, "theme");
      const profile = join(root, "profile");
      const mail = join(profile, "Mail", "Local Folders");
      await mkdir(theme);
      await mkdir(mail, { recursive: true });
      await writeFile(join(theme, "manifest.json"), JSON.stringify(manifest));
      await writeFile(join(mail, "Inbox"), INBOX);
      await writeFile(join(profile, "session.json"), JSON.stringify(SESSION));
      await writeFile(join(profile, "xulstore.json"), JSON.stringify(WINDOW));
      await writeFile(
        join(profile, "user.js"),
        Object.entries(PREFERENCES)
          .map(entry => `user_pref(${JSON.stringify(entry).slice(1, -1)});\n`)
          .join("")
      );

      return {
        args: [
          "--profile",
          profile,
          "--no-remote",
          "--offline",
          "--marionette"
        ],
        // The mailbox loads after the window shows.
        accents: colors.sidebar ? [toHex(colors.sidebar)] : [],
        background: toHex(visible),
        env: { MOZ_CRASHREPORTER_DISABLE: "1", TZ: "UTC" },
        setup: async signal => installTheme(profile, theme, signal),
        // Only the status bar shows the frame, and only the header the toolbar.
        share: 0.02
      };
    }
  });
}
