/* -------------------------------------------------------------------

                       🗲 Storm Software - Razorwind

 This code was released as part of the Razorwind project. Razorwind
 is maintained by Storm Software under the Apache-2.0 license, and is
 free for commercial and private use. For more information, please visit
 our licensing page at https://stormsoftware.com/licenses/projects/razorwind.

    10| Website:                  https://stormsoftware.com
 Repository:               https://github.com/storm-software/razorwind
 Documentation:            https://docs.stormsoftware.com/projects/razorwind
 Contact:                  https://stormsoftware.com/contact

 SPDX-License-Identifier:  Apache-2.0

 ------------------------------------------------------------------- */

import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { uniquePlugins } from "../../src/lib/resolve-config";
import { writeGeneratedDocuments } from "../../src/lib/write-documents";
import type { Plugin } from "../../src/types/plugin";

describe("uniquePlugins", () => {
  it("keeps the first plugin for each name", () => {
    const first: Plugin = { name: "css:generate", generate: () => ({}) };
    const duplicate: Plugin = {
      name: "css:generate",
      generate: () => ({})
    };
    const other: Plugin = { name: "docgen:generate", generate: () => ({}) };

    expect(uniquePlugins([first, other, duplicate])).toEqual([first, other]);
  });

  it("keeps plugins that only contribute parser or preprocessor hooks", () => {
    const parserOnly: Plugin = {
      name: "parser-only",
      parsers: [
        {
          pattern: /\.tokens$/,
          parser: contents => JSON.parse(contents)
        }
      ]
    };
    const preprocessorOnly: Plugin = {
      name: "preprocessor-only",
      preprocessors: [dictionary => dictionary]
    };

    expect(uniquePlugins([parserOnly, preprocessorOnly])).toEqual([
      parserOnly,
      preprocessorOnly
    ]);
  });
});

describe("writeGeneratedDocuments", () => {
  it("writes chunk content to absolute and cwd-relative paths", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-write-documents-"));
    const absolutePath = join(dir, "nested", "absolute.css");

    const written = await writeGeneratedDocuments(
      {
        "relative.md": {
          path: "relative.md",
          chunks: [{ content: "# relative\n" }]
        },
        [absolutePath]: {
          path: absolutePath,
          chunks: [{ content: ":root {}\n" }]
        }
      },
      dir
    );

    expect(written).toEqual([join(dir, "relative.md"), absolutePath]);
    expect(await readFile(join(dir, "relative.md"), "utf8")).toBe(
      "# relative\n"
    );
    expect(await readFile(absolutePath, "utf8")).toBe(":root {}\n");
  });

  it("writes asset bytes without decoding them as text", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-write-documents-"));
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);

    expect(
      await writeGeneratedDocuments(
        { "INSTALL.md": { path: "INSTALL.md", chunks: [{ content: "x" }] } },
        dir,
        [{ path: "screenshots/a.png", bytes }]
      )
    ).toEqual([join(dir, "screenshots/a.png"), join(dir, "INSTALL.md")]);
    expect(
      new Uint8Array(await readFile(join(dir, "screenshots/a.png")))
    ).toEqual(bytes);
  });

  it("publishes nothing and removes temporary files when a write fails", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-write-documents-"));
    await writeFile(join(dir, "blocked"), "");

    await expect(
      writeGeneratedDocuments(
        { "INSTALL.md": { path: "INSTALL.md", chunks: [{ content: "x" }] } },
        dir,
        [
          { path: "a.png", bytes: new Uint8Array([0xff, 0x00]) },
          { path: "blocked/b.png", bytes: new Uint8Array([0xff, 0x00]) }
        ]
      )
    ).rejects.toThrow();
    expect(await readdir(dir)).toEqual(["blocked"]);
  });
});
