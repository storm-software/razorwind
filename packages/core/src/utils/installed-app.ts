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

import { spawn } from "node:child_process";
import { open, realpath } from "node:fs/promises";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { withCleanup } from "./screenshots";

/**
 * Return the real path of an installed program.
 *
 * Rejects launcher scripts such as `code`. They start the app in the
 * background and exit, which leaves it without a connection to this process.
 */
export async function checkExecutable(
  plugin: string,
  executablePath: string,
  example: string,
  /** Name of the screenshot option that holds the path. */
  option = "executablePath"
): Promise<string> {
  const path = await realpath(executablePath).catch((error: unknown) => {
    throw new Error(
      `@razorwind/${plugin} screenshots.${option} "${executablePath}" was not found.`,
      { cause: error }
    );
  });
  const file = await open(path);
  const { buffer } = await withCleanup(
    async () => file.read({ buffer: new Uint8Array(2) }),
    async () => file.close()
  );
  if (String.fromCodePoint(...buffer) === "#!") {
    throw new Error(
      `@razorwind/${plugin} screenshots.${option} "${executablePath}" is a script. Use the program it starts, such as ${example} on Linux.`
    );
  }

  return path;
}

/** Start a private X server, so no window appears on the user's desktop. */
export async function openDisplay(
  signal: AbortSignal,
  /** Folder for a file with the current picture. See {@link readFrame}. */
  frames?: string
): Promise<{ name: string; close: () => Promise<void> }> {
  const server = spawn(
    "Xvfb",
    [
      ...["-displayfd", "3", "-screen", "0", "1920x1200x24"],
      ...["-nocursor", "-nolisten", "tcp"],
      ...(frames ? ["-fbdir", frames] : [])
    ],
    {
      signal,
      killSignal: "SIGKILL",
      stdio: ["ignore", "ignore", "pipe", "pipe"]
    }
  );
  const exited = new Promise<void>(resolve => {
    server.once("close", () => resolve());
  });
  const close = async () => {
    server.kill("SIGKILL");
    await exited;
  };

  const name = await new Promise<string>((resolve, reject) => {
    let log = "";
    server.stderr!.on("data", chunk => {
      log += String(chunk);
    });
    server.once("error", (error: NodeJS.ErrnoException) => {
      reject(
        error.code === "ENOENT"
          ? new Error(
              'Screenshots of installed apps on Linux need Xvfb, which was not found. Install it, for example with "sudo apt install xvfb".',
              { cause: error }
            )
          : error
      );
    });
    server.once("close", () => reject(new Error(`Xvfb did not start. ${log}`)));
    (server.stdio[3] as Readable).once("data", chunk =>
      resolve(`:${String(chunk).trim()}`)
    );
  });

  return { name, close };
}

/** Stop a program and everything it started in its process group. */
export function killApp(pid: number | undefined): void {
  if (pid === undefined) {
    return;
  }
  try {
    process.kill(process.platform === "win32" ? pid : -pid, "SIGKILL");
  } catch {
    // It has already exited.
  }
}

/** Only what a program needs to start. No credentials, profile or desktop. */
export function isolatedEnvironment(
  root: string,
  display: string | undefined
): Record<string, string> {
  const { LANG, PATH, SystemRoot } = process.env;

  return Object.fromEntries(
    Object.entries({
      LANG,
      PATH,
      SystemRoot,
      DISPLAY: display,
      HOME: root,
      USERPROFILE: root,
      APPDATA: root,
      LOCALAPPDATA: root,
      TMPDIR: root,
      TEMP: root,
      XDG_CACHE_HOME: join(root, "cache"),
      XDG_CONFIG_HOME: join(root, "config"),
      XDG_DATA_HOME: join(root, "data"),
      XDG_RUNTIME_DIR: root
    }).filter((entry): entry is [string, string] => entry[1] !== undefined)
  );
}
