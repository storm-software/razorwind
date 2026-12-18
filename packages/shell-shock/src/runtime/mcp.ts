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

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export type McpClient = "claude" | "cursor" | "vscode" | "codex" | "opencode";

/** The MCP server a client should start: its config key and the command line. */
export interface McpServer {
  name: string;
  command: string[];
}

export interface McpClientInfo {
  label: string;
  /** Project config file, or `undefined` when the client only reads user-level config (Codex). */
  configPath?: string;
  /** The matching `skills` command agent. */
  agent: string;
  config?: (server: McpServer) => Record<string, unknown>;
}

const stdio = ({ command }: McpServer) => ({
  command: command[0],
  args: command.slice(1)
});

/** Config file and server entry for each client (mirrors `shadcn mcp init`). */
export const MCP_CLIENTS: Record<McpClient, McpClientInfo> = {
  claude: {
    label: "Claude Code",
    configPath: ".mcp.json",
    agent: "claude-code",
    config: server => ({ mcpServers: { [server.name]: stdio(server) } })
  },
  cursor: {
    label: "Cursor",
    configPath: ".cursor/mcp.json",
    agent: "cursor",
    config: server => ({ mcpServers: { [server.name]: stdio(server) } })
  },
  vscode: {
    label: "VS Code",
    configPath: ".vscode/mcp.json",
    agent: "github-copilot",
    config: server => ({ servers: { [server.name]: stdio(server) } })
  },
  // Like shadcn, Codex's user-level config is left to the user.
  codex: { label: "Codex", agent: "codex" },
  opencode: {
    label: "OpenCode",
    configPath: "opencode.json",
    agent: "opencode",
    config: server => ({
      $schema: "https://opencode.ai/config.json",
      mcp: {
        [server.name]: { type: "local", command: server.command, enabled: true }
      }
    })
  }
};

export function getMcpClient(client: string): McpClientInfo {
  const info = MCP_CLIENTS[client as McpClient];
  if (!info) {
    throw new Error(
      `Unknown MCP client: ${client}. Available clients: ${Object.keys(MCP_CLIENTS).join(", ")}.`
    );
  }

  return info;
}

/**
 * Add `server` to the client's project config in `root`, keeping the client's other servers and settings. Returns a message for the user: the file written, or for Codex the `~/.codex/config.toml` entry to add by hand.
 */
export async function configureMcpClient(
  root: string,
  client: string,
  server: McpServer
): Promise<string> {
  const { label, configPath, config } = getMcpClient(client);
  if (!configPath || !config) {
    return `To configure the ${server.name} MCP server in ${label}, add this to ~/.codex/config.toml and restart ${label}:\n\n[mcp_servers.${server.name}]\ncommand = ${JSON.stringify(server.command[0])}\nargs = ${JSON.stringify(server.command.slice(1)).replaceAll(",", ", ")}\n`;
  }

  const path = resolve(root, configPath);
  const existing: Record<string, any> = existsSync(path)
    ? JSON.parse(await readFile(path, "utf8"))
    : {};

  // Merge one level deep so only this server's entry is replaced.
  const merged = { ...existing };
  for (const [key, value] of Object.entries(config(server))) {
    merged[key] =
      value && typeof value === "object" && !Array.isArray(value)
        ? { ...existing[key], ...value }
        : value;
  }

  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(merged, null, 2)}\n`, "utf8");

  return `Added the ${server.name} MCP server to ${configPath}. Restart ${label} to load it.`;
}
