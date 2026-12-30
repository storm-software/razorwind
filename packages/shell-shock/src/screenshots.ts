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
import { mkdir, readdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";

const run = promisify(execFile);

/** A small CLI. Shell Shock reads its help from the types and comments. */
const PROJECT: Record<string, string> = {
  "package.json": JSON.stringify({
    name: "harbor",
    version: "1.0.0",
    private: true,
    type: "module",
    description: "Manage the ships in your harbor.",
    bin: { harbor: "./dist/bin.mjs" }
  }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ESNext",
      module: "ESNext",
      moduleResolution: "Bundler",
      skipLibCheck: true
    },
    include: ["src", "*.ts"]
  }),
  "shell-shock.config.ts": `import { defineConfig } from "@shell-shock/core/config";
import preset from "@shell-shock/preset-cli";
import theme from "./theme.json" with { type: "json" };

export default defineConfig({
  name: "harbor",
  skipCache: true,
  input: "src/commands",
  output: { storage: "fs" },
  plugins: [
    preset({ theme, changelog: false, completions: false, skills: false })
  ]
});
`,
  "src/commands/dock/command.ts": `interface DockOptions {
  /** The pier to dock at. */
  pier: string;
  /** Unload the cargo after docking. */
  unload?: boolean;
}

/** Dock a ship at a pier. */
export default function dock(options: DockOptions) {
  console.log(options.pier);
}
`,
  // With one command, Shell Shock takes its folder for the commands folder.
  "src/commands/list/command.ts": `interface ListOptions {
  /** Only show ships at this pier. */
  pier?: string;
}

/** List the ships in the harbor. */
export default function list(options: ListOptions) {
  console.log(options.pier);
}
`
};

/** Same call as the build target of `@shell-shock/nx`. */
const BUILD = `import api from "@shell-shock/core/api";

const root = "packages/harbor";
const configFile = root + "/shell-shock.config.ts";
await api({
  command: "build",
  options: {
    name: "harbor",
    executionId: "harbor:build:00",
    cwd: process.cwd(),
    root,
    configFile,
    configIndex: 0,
    framework: { name: "shell-shock", orgId: "storm-software" }
  },
  inlineConfig: {
    command: "build",
    root,
    configFile,
    projectType: "application",
    output: { path: root + "/dist", copy: false }
  }
});
process.exit(0);
`;

/** Built-in renderer that builds a small CLI with the theme and shows its help. */
export function shellShockScreenshots(
  terminalPath: string,
  projectPath: string
): ScreenshotProvider {
  return terminalScreenshots({
    plugin: "shell-shock",
    scenes: [{ id: "help", alt: "Help of a command-line app" }],
    executablePath: terminalPath,
    option: "terminalPath",
    prepare: async ({ files, signal }, root) => {
      const modules = join(projectPath, "node_modules");
      for (const name of ["@shell-shock/core", "@shell-shock/preset-cli"]) {
        if (!existsSync(join(modules, name))) {
          throw new Error(
            `@razorwind/shell-shock screenshots.projectPath "${projectPath}" has no node_modules/${name}. Set it to the full path of a folder where Shell Shock is installed.`
          );
        }
      }

      const workspace = join(root, "workspace");
      const project = join(workspace, "packages", "harbor");
      for (const [path, content] of Object.entries({
        ...PROJECT,
        "theme.json": files[0]!.content
      })) {
        await mkdir(dirname(join(project, path)), { recursive: true });
        await writeFile(join(project, path), content);
      }
      await writeFile(join(workspace, "package.json"), '{"private":true}');
      await writeFile(join(workspace, "build.mjs"), BUILD);
      // Without a workspace file or Git repository, the build never finishes.
      await writeFile(
        join(workspace, "pnpm-workspace.yaml"),
        "packages:\n  - packages/*\n"
      );
      // A folder of links, because the build writes a cache next to them.
      await mkdir(join(workspace, "node_modules"));
      for (const name of await readdir(modules)) {
        if (!name.startsWith(".")) {
          await symlink(
            join(modules, name),
            join(workspace, "node_modules", name)
          );
        }
      }

      const env = {
        // The built CLI does not start without it.
        FORCE_COLOR: "3",
        // It would install any public npm package that is also called harbor.
        SKIP_UPDATE_CHECK: "1"
      };
      const help = [join(project, "dist", "bin.mjs"), "dock", "--help"];
      try {
        for (const args of [["build.mjs"], help]) {
          await run(process.execPath, args, {
            cwd: workspace,
            env: { ...env, PATH: process.env.PATH, HOME: root },
            signal,
            killSignal: "SIGKILL",
            maxBuffer: 64 * 1024 * 1024
          });
        }
      } catch (error) {
        signal.throwIfAborted();
        const log = stripVTControlCharacters(
          (error as { stderr?: string }).stderr ?? String(error)
        );
        const reasons = new Set(log.match(/^\w*Error\b.*: .+$/gm));
        throw new Error(
          `The Shell Shock install in "${projectPath}" could not build the sample app. ${[...reasons].slice(0, 4).join("\n")}`,
          { cause: error }
        );
      }

      return {
        fontSize: 7,
        command: [
          "sh",
          "-c",
          // Hides the cursor.
          String.raw`printf '\033[?25l'; "$@"; : > "$HOME/ready"; exec sleep infinity`,
          "sh",
          process.execPath,
          ...help
        ],
        env
      };
    }
  });
}
