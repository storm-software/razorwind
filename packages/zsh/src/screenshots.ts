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
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** A Zsh theme has no background of its own, so these are fixed. */
const TERMINAL = "background = #1e1e2e\nforeground = #cdd6f4\n";

/**
 * Types one command at each prompt, so the image shows the prompt after a
 * success, in a changed repository and after an error.
 */
const ZSHRC = `zstyle ':omz:update' mode disabled
# The next command would run before a background check is done.
zstyle ':omz:alpha:lib:git' async-prompt no
plugins=()
source "$ZSH/oh-my-zsh.sh"
scene=('ls' 'echo "// Pier 4" >> ships.ts' 'cat pier.ts')
next-command() {
  if (( $#scene )); then
    BUFFER=$scene[1]
    shift scene
    zle accept-line
  else
    : > "$HOME/ready"
  fi
}
zle -N zle-line-init next-command
`;

/** Built-in renderer that shows generated prompts in a real Zsh session. */
export function zshScreenshots(
  terminalPath: string,
  ohMyZshPath: string
): ScreenshotProvider {
  return terminalScreenshots({
    plugin: "zsh",
    scenes: [{ id: "prompt", alt: "Zsh prompt in a Git repository" }],
    executablePath: terminalPath,
    option: "terminalPath",
    prepare: async ({ files }, root) => {
      if (!existsSync(join(ohMyZshPath, "oh-my-zsh.sh"))) {
        throw new Error(
          `@razorwind/zsh screenshots.ohMyZshPath "${ohMyZshPath}" has no oh-my-zsh.sh. Set it to your Oh My Zsh folder, with its full path.`
        );
      }
      const custom = join(root, "custom");
      const project = join(root, "harbor");
      await mkdir(join(custom, "themes"), { recursive: true });
      await mkdir(project);
      await writeFile(join(root, ".zshrc"), ZSHRC);
      await writeFile(
        join(custom, "themes", "preview.zsh-theme"),
        // Keep the user's login and computer name out of the image.
        files[0]!.content
          .replaceAll(/(?<!%)%n/g, "captain")
          .replaceAll(/(?<!%)%m/gi, "harbor")
      );
      await writeFile(join(project, "ships.ts"), "export const ships = 12;\n");

      const git = async (...args: string[]) =>
        run("git", args, {
          cwd: project,
          env: {
            PATH: process.env.PATH,
            HOME: root,
            GIT_CONFIG_NOSYSTEM: "1"
          }
        });
      try {
        await run("zsh", ["-f", "-c", ":"]);
        await git("init", "--quiet", "--initial-branch=main");
        await git("add", ".");
        await git(
          ...["-c", "user.name=Captain", "-c", "user.email=captain@localhost"],
          ...["commit", "--quiet", "--message=Add ships"]
        );
      } catch (error) {
        throw new Error(
          `Zsh screenshots need zsh and git 2.28 or later on your PATH. ${String(error)}`,
          { cause: error }
        );
      }

      return {
        theme: TERMINAL,
        command: ["zsh", "-d", "-i"],
        cwd: project,
        env: {
          GIT_CONFIG_NOSYSTEM: "1",
          ZDOTDIR: root,
          ZSH: ohMyZshPath,
          ZSH_CACHE_DIR: join(root, "omz-cache"),
          ZSH_CUSTOM: custom,
          ZSH_THEME: "preview"
        }
      };
    }
  });
}
