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

import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { configureMcpClient } from "../src/runtime/mcp";

const server = { name: "acme", command: ["npx", "-y", "@acme/cli", "mcp"] };

describe("configureMcpClient", () => {
  it("merges the server into an existing client config", async () => {
    const root = await mkdtemp(join(tmpdir(), "razorwind-mcp-"));
    await mkdir(join(root, ".vscode"));
    await writeFile(
      join(root, ".vscode/mcp.json"),
      JSON.stringify({ servers: { other: { command: "x" } }, inputs: [] })
    );

    expect(await configureMcpClient(root, "vscode", server)).toContain(
      ".vscode/mcp.json"
    );
    expect(
      JSON.parse(await readFile(join(root, ".vscode/mcp.json"), "utf8"))
    ).toEqual({
      servers: {
        other: { command: "x" },
        acme: { command: "npx", args: ["-y", "@acme/cli", "mcp"] }
      },
      inputs: []
    });
  });

  it("prints the Codex entry instead of writing a file", async () => {
    const root = await mkdtemp(join(tmpdir(), "razorwind-mcp-"));
    expect(await configureMcpClient(root, "codex", server)).toContain(
      '[mcp_servers.acme]\ncommand = "npx"\nargs = ["-y", "@acme/cli", "mcp"]'
    );
  });

  it("rejects unknown clients", async () => {
    await expect(configureMcpClient("/tmp", "emacs", server)).rejects.toThrow(
      "Available clients: claude, cursor, vscode, codex, opencode"
    );
  });
});
