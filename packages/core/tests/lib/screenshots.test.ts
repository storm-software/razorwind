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

import type { GeneratedDocument } from "@power-plant/core";
import { execute } from "@power-plant/core";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  symlink,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generator } from "../../src/index";
import {
  generateAllPluginDocuments,
  generatePluginDocuments
} from "../../src/lib/generate";
import { materializeScreenshots } from "../../src/lib/screenshots";
import { writeGeneratedDocuments } from "../../src/lib/write-documents";
import type { Schema } from "../../src/schema";
import type { Config } from "../../src/types/config";
import type { Plugin } from "../../src/types/plugin";
import type {
  ScreenshotCapture,
  ScreenshotOptions,
  ScreenshotProvider
} from "../../src/types/screenshots";
import { createDocument } from "../../src/utils/index";
import {
  browserScreenshots,
  requestScreenshots
} from "../../src/utils/screenshots";

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(data.length, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), body.length + 4);
  return chunk;
}

/** A valid 1x1 PNG. Its bytes are not valid UTF-8. */
function png(red: number, width = 1): Buffer {
  const header = Buffer.from([0, 0, 0, width, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(Buffer.from([0, red, 0, 0]))),
    pngChunk("IEND", Buffer.alloc(0))
  ]);
}

const capture: ScreenshotCapture = async ({ files }) =>
  png(files[0]!.content.length % 256);
const examples = [
  { id: "code", alt: "Code" },
  { id: "json", alt: "JSON [config]" }
];

interface FakeOptions {
  screenshots?: boolean | ScreenshotOptions;
  name?: string;
  outputPath?: string;
  provider?: ScreenshotProvider;
  /** Theme file names. */
  themes?: string[];
  displayName?: string;
  guide?: string;
  /** Use the default `-<theme>` suffix instead of theme directories. */
  suffix?: boolean;
  members?: string[];
}

function generateDocuments(
  options: FakeOptions
): Record<string, GeneratedDocument> {
  const {
    name = "fake",
    outputPath = "out",
    themes = ["ocean.json"],
    displayName,
    members
  } = options;
  const documents: Record<string, GeneratedDocument> = {};
  const add = (file: string, content: string, language: string) => {
    documents[`${outputPath}/${file}`] = createDocument<Schema, object>(
      `${outputPath}/${file}`,
      content,
      { name },
      options.suffix
        ? undefined
        : (_path, theme) => `${outputPath}/${theme}/${file}`,
      language
    );
  };

  for (const file of themes) {
    add(file, `{"file":"${file}"}`, "json");
  }
  add("INSTALL.md", options.guide ?? "# Install\n\n*   step\n", "markdown");

  requestScreenshots(documents, {
    plugin: name,
    screenshots: options.screenshots,
    guide: `${outputPath}/INSTALL.md`,
    provider: options.provider,
    themes: members
      ? members.map(member => ({
          displayName: member,
          member,
          documents: [`${outputPath}/${themes[0]!}`]
        }))
      : themes.map(file => ({
          displayName: displayName ?? file.replace(".json", ""),
          documents: [`${outputPath}/${file}`]
        }))
  });

  return documents;
}

function fakePlugin(options: FakeOptions, overrides?: Partial<Plugin>): Plugin {
  return {
    name: options.name ?? "fake",
    generate: () => generateDocuments(options),
    ...overrides
  };
}

const color = (value: string) => ({
  color: { fg: { $type: "color" as const, $value: value } }
});
const splitTokens = {
  base: color("#777777"),
  dark: color("#eeeeee"),
  light: color("#111111")
};

function run(plugins: Plugin[], tokens: Schema["tokens"] = color("#111111")) {
  return {
    spec: { tokens, components: {}, icons: {}, fonts: {} } as Schema,
    config: { cwd: "/tmp", plugins } as unknown as Config
  };
}

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), "razorwind-screenshots-"));
}

function guideText(document: GeneratedDocument | undefined): string {
  return (document?.chunks ?? []).map(chunk => chunk.content).join("");
}

/** Resolve every image link in a guide on disk and return the image bytes. */
async function linkedImages(guide: string): Promise<Buffer[]> {
  const links = [
    ...(await readFile(guide, "utf8")).matchAll(/\]\((\.\/[^)]+\.png)\)/g)
  ].map(match => match[1]!);

  return Promise.all(
    links.map(async link =>
      readFile(resolve(dirname(guide), decodeURIComponent(link)))
    )
  );
}

describe("generator output hook", () => {
  it("writes PNG bytes and a formatted guide through Power Plant", async () => {
    const dir = await tempDir();
    const calls: unknown[] = [];
    const plugin = fakePlugin({
      themes: ["ocean.json", "sand.json"],
      screenshots: {
        examples,
        capture: async context => {
          calls.push(context.files);
          return capture(context);
        }
      }
    });
    // The config file is imported in this process, so it can read a global.
    vi.stubGlobal("screenshotTestPlugin", plugin);
    await writeFile(
      join(dir, "razorwind.config.mjs"),
      `export default [
  { tokens: ${JSON.stringify(splitTokens)}, plugins: [globalThis.screenshotTestPlugin] }
];\n`
    );

    await execute(generator, { cwd: dir, configFile: "razorwind.config.mjs" });
    vi.unstubAllGlobals();

    for (const theme of ["dark", "light"]) {
      const guide = join(dir, "out", theme, "INSTALL.md");
      const text = await readFile(guide, "utf8");
      // Prettier rewrote the setup prose, and the section follows it.
      expect(text.startsWith("# Install\n\n- step\n\n## Screenshots\n")).toBe(
        true
      );
      expect(await linkedImages(guide)).toHaveLength(4);
    }
    expect(calls).toHaveLength(8);
    // Captures see the formatted text that lands on disk.
    expect(calls[0]).toEqual([
      {
        path: "out/dark/ocean.json",
        content: await readFile(join(dir, "out/dark/ocean.json"), "utf8")
      }
    ]);

    // Links stay valid after the output is moved.
    await rename(join(dir, "out"), join(dir, "moved"));
    expect(
      await linkedImages(join(dir, "moved", "dark", "INSTALL.md"))
    ).toHaveLength(4);
  }, 30_000);
});

describe("written output", () => {
  it("keeps every link valid across output shapes, reruns, and moves", async () => {
    const dir = await tempDir();
    const screenshots = { examples, capture };
    const runs = [
      run(
        [
          fakePlugin({
            name: "folders",
            outputPath: "out/folders",
            screenshots
          }),
          fakePlugin({
            name: "suffix",
            outputPath: "out/suffix",
            suffix: true,
            guide: "Custom guide",
            themes: ["a b.json", "c (1).json"],
            displayName: "Same name",
            screenshots: { examples: examples.slice(0, 1), capture }
          }),
          fakePlugin(
            {
              name: "combined",
              outputPath: "out/combined",
              members: ["light", "dark"],
              screenshots
            },
            { themeGeneration: "combined" }
          ),
          fakePlugin({ name: "off", outputPath: "out/off" })
        ],
        splitTokens
      ),
      run([
        fakePlugin({
          name: "folders",
          outputPath: "out/second-run",
          screenshots
        })
      ])
    ];
    const publish = async () => {
      const { documents, assets } = await materializeScreenshots(
        await generateAllPluginDocuments(runs),
        dir
      );
      await writeGeneratedDocuments(documents, dir, assets);
      return assets;
    };
    const readGuides = async (root: string) => {
      const files = await readdir(join(dir, root), { recursive: true });
      return Object.fromEntries(
        await Promise.all(
          files
            .filter(file => /INSTALL[^/]*\.md$/.test(file))
            .sort()
            .map(async file => [
              file,
              await linkedImages(join(dir, root, file))
            ])
        )
      ) as Record<string, Buffer[]>;
    };

    const assets = await publish();
    const guides = await readGuides("out");
    expect(
      Object.entries(guides).map(([file, images]) => [file, images.length])
    ).toEqual([
      ["combined/INSTALL.md", 4],
      ["folders/dark/INSTALL.md", 2],
      ["folders/light/INSTALL.md", 2],
      ["off/dark/INSTALL.md", 0],
      ["off/light/INSTALL.md", 0],
      ["second-run/INSTALL.md", 2],
      ["suffix/INSTALL-dark.md", 2],
      ["suffix/INSTALL-light.md", 2]
    ]);
    expect(assets).toHaveLength(14);
    for (const { path, bytes } of assets) {
      expect(await readFile(join(dir, path))).toEqual(bytes);
    }

    await publish();
    expect(await readGuides("out")).toEqual(guides);
    await rename(join(dir, "out"), join(dir, "moved"));
    expect(await readGuides("moved")).toEqual(guides);
  });
});

describe("materializeScreenshots", () => {
  it("returns documents unchanged when nothing is requested", async () => {
    const documents = generateDocuments({ screenshots: false });
    const output = await materializeScreenshots(documents);

    expect(output.documents).toBe(documents);
    expect(output.assets).toEqual([]);
    for (const document of Object.values(documents)) {
      expect(Object.keys(document.meta!.data!)).toEqual(["appendTheme"]);
    }
  });

  it("appends one ordered section after a verbatim guide", async () => {
    const guide = "# Custom\n\n*  keep   this";
    const { documents, assets } = await materializeScreenshots(
      generateDocuments({
        guide,
        themes: ["b (1).json", "a.json"],
        displayName: "Sea_Foam",
        screenshots: { examples, capture }
      })
    );

    expect(guideText(documents["out/INSTALL.md"])).toBe(`${guide}

## Screenshots

### Sea\\_Foam

![Sea\\_Foam — Code](./screenshots/b%20%281%29/code.png)

![Sea\\_Foam — JSON \\[config\\]](./screenshots/b%20%281%29/json.png)

### Sea\\_Foam

![Sea\\_Foam — Code](./screenshots/a/code.png)

![Sea\\_Foam — JSON \\[config\\]](./screenshots/a/json.png)
`);
    expect(assets.map(asset => asset.path)).toEqual([
      "out/screenshots/b (1)/code.png",
      "out/screenshots/b (1)/json.png",
      "out/screenshots/a/code.png",
      "out/screenshots/a/json.png"
    ]);
    expect(Object.keys(documents).at(-1)).toBe("out/INSTALL.md");

    // The request is spent, so a second pass adds nothing.
    const again = await materializeScreenshots(documents);
    expect(again.assets).toEqual([]);
    expect(again.documents).toBe(documents);
  });

  it("only writes files when includeInGuide is false", async () => {
    const { documents, assets } = await materializeScreenshots(
      generateDocuments({
        screenshots: {
          examples,
          capture,
          includeInGuide: false,
          directory: "./img/"
        }
      })
    );

    expect(guideText(documents["out/INSTALL.md"])).toBe(
      "# Install\n\n*   step\n"
    );
    expect(assets.map(asset => asset.path)).toEqual([
      "out/img/ocean/code.png",
      "out/img/ocean/json.png"
    ]);
  });

  it("namespaces images when split guides share a directory", async () => {
    const { spec, config } = run(
      [
        fakePlugin({
          suffix: true,
          members: ["main", "alt"],
          screenshots: { examples: examples.slice(0, 1), capture }
        })
      ],
      splitTokens
    );
    const { documents, assets } = await materializeScreenshots(
      await generatePluginDocuments(spec, config)
    );

    expect(assets.map(asset => asset.path).sort()).toEqual([
      "out/screenshots/INSTALL-dark/alt/code.png",
      "out/screenshots/INSTALL-dark/main/code.png",
      "out/screenshots/INSTALL-light/alt/code.png",
      "out/screenshots/INSTALL-light/main/code.png"
    ]);
    expect(guideText(documents["out/INSTALL-dark.md"])).toContain(
      "(./screenshots/INSTALL-dark/main/code.png)"
    );
  });

  it("passes collection members to a combined plugin once", async () => {
    const seen = vi.fn(capture);
    const { spec, config } = run(
      [
        fakePlugin(
          {
            members: ["light", "dark"],
            screenshots: { examples: examples.slice(0, 1), capture: seen }
          },
          { themeGeneration: "combined" }
        )
      ],
      splitTokens
    );
    await materializeScreenshots(await generatePluginDocuments(spec, config));

    expect(seen.mock.calls.map(([context]) => context.theme.member)).toEqual([
      "light",
      "dark"
    ]);
    expect(seen.mock.calls[0]![0].files[0]!.path).toBe("out/ocean.json");
  });

  it("keeps config runs apart and rejects mixed ownership", async () => {
    const screenshots = { examples: examples.slice(0, 1), capture };
    const separate = await materializeScreenshots(
      await generateAllPluginDocuments([
        run([fakePlugin({ screenshots, outputPath: "a" })]),
        run([fakePlugin({ screenshots, outputPath: "b" })])
      ])
    );
    expect(separate.assets.map(asset => asset.path)).toEqual([
      "a/screenshots/ocean/code.png",
      "b/screenshots/ocean/code.png"
    ]);

    // The second run replaces the theme file, but not the first run's guide.
    const mixed = await generateAllPluginDocuments([
      run([fakePlugin({ screenshots })]),
      run([
        {
          name: "other",
          generate: () => ({
            "out/ocean.json": { path: "out/ocean.json", chunks: [] }
          })
        }
      ])
    ]);
    await expect(materializeScreenshots(mixed)).rejects.toThrow(
      /another plugin or config run replaced it/
    );

    const { spec, config } = run([
      fakePlugin({ screenshots }),
      fakePlugin({ screenshots, name: "second" })
    ]);
    await expect(
      materializeScreenshots(await generatePluginDocuments(spec, config))
    ).rejects.toThrow(/both write "out\/INSTALL.md"/);
  });

  it("rejects destinations another output already uses", async () => {
    const screenshots = { examples: examples.slice(0, 1), capture };
    await expect(
      materializeScreenshots(
        generateDocuments({ screenshots, themes: ["Ocean.json", "ocean.css"] })
      )
    ).rejects.toThrow(/used by more than one generated file/);
    await expect(
      materializeScreenshots({
        ...generateDocuments({ screenshots }),
        "out/screenshots/ocean/code.png": {
          path: "out/screenshots/ocean/code.png"
        }
      })
    ).rejects.toThrow(/used by more than one generated file/);
  });

  it("rejects a screenshot directory symlinked out of the guide", async () => {
    const dir = await tempDir();
    await mkdir(join(dir, "out"));
    await mkdir(join(dir, "elsewhere"));
    await symlink(join(dir, "elsewhere"), join(dir, "out", "screenshots"));

    await expect(
      materializeScreenshots(
        generateDocuments({ screenshots: { examples, capture } }),
        dir
      )
    ).rejects.toThrow(/symbolic link/);
  });

  it("names the plugin, theme, example, and fix when a capture fails", async () => {
    const failing = async (screenshots: ScreenshotOptions) =>
      materializeScreenshots(generateDocuments({ screenshots }));

    await expect(
      failing({
        examples,
        capture: async () => {
          throw new Error("no display");
        }
      })
    ).rejects.toThrow(
      /plugin "fake", theme "ocean", example "code": no display\n.*screenshots: false/
    );
    await expect(
      failing({ examples, capture: async () => Buffer.from("<svg/>") })
    ).rejects.toThrow(/complete PNG/);
    await expect(
      failing({ examples, capture: async () => png(1).subarray(0, -1) })
    ).rejects.toThrow(/complete PNG/);
    await expect(
      failing({ examples, capture: async () => png(1, 0) })
    ).rejects.toThrow(/empty PNG/);
  });

  it("times out a capture that ignores its signal", async () => {
    let signal: AbortSignal | undefined;
    await expect(
      settle(
        generateDocuments({
          screenshots: {
            examples,
            timeout: 20,
            capture: async context => {
              signal = context.signal;
              return new Promise(() => {});
            }
          }
        })
      )
    ).rejects.toThrow(
      /timed out after 20 ms\.\nCleanup also failed: The capture did not stop within 5000 ms/
    );
    expect(signal?.aborted).toBe(true);
  });

  it("opens a provider once and closes it after success or failure", async () => {
    const close = vi.fn(async () => {});
    const session = vi.fn(capture);
    const open = vi.fn(async () => ({ capture: session, close }));
    const provider = { scenes: examples, open };

    await materializeScreenshots(
      generateDocuments({
        provider,
        screenshots: true,
        themes: ["a.json", "b.json"]
      })
    );
    expect(session.mock.calls.map(([context]) => context.example.id)).toEqual([
      "code",
      "code"
    ]);
    expect(open).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);

    session.mockRejectedValueOnce(new Error("crashed"));
    await expect(
      materializeScreenshots(generateDocuments({ provider, screenshots: true }))
    ).rejects.toThrow(/crashed/);
    expect(close).toHaveBeenCalledTimes(2);
  });
});

/** Materialize with a fake clock, so time limits pass without waiting. */
async function settle(documents: Record<string, GeneratedDocument>) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let done = false;
  const result = materializeScreenshots(documents).finally(() => {
    done = true;
  });
  result.catch(() => undefined);
  while (!done) {
    await vi.advanceTimersByTimeAsync(10);
    // Let real file system work finish between steps.
    await new Promise(resolve => {
      setImmediate(resolve);
    });
  }

  return result;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("renderer lifecycle", () => {
  const hang = async () => new Promise<never>(() => {});
  /** Wait for an abort, as a well-behaved renderer does. */
  const untilAborted = async (signal: AbortSignal) =>
    new Promise<void>(resolve => {
      signal.addEventListener("abort", () => {
        resolve();
      });
    });
  const request = (open: ScreenshotProvider["open"], timeout = 20) =>
    generateDocuments({
      provider: { scenes: examples, open },
      screenshots: { timeout }
    });

  it("closes a session that arrives after startup timed out", async () => {
    const close = vi.fn(async () => {});
    const session = vi.fn(capture);
    await expect(
      settle(
        request(async signal => {
          await untilAborted(signal);
          return { capture: session, close };
        })
      )
    ).rejects.toThrow(/"code": Starting the renderer timed out after 20 ms/);
    expect(close).toHaveBeenCalledTimes(1);
    expect(session).not.toHaveBeenCalled();
  });

  it("closes a session that arrives after the call returned", async () => {
    const close = vi.fn(async () => {});
    const { promise, resolve: arrive } = Promise.withResolvers<{
      capture: ScreenshotCapture;
      close: () => Promise<void>;
    }>();
    await expect(settle(request(async () => promise))).rejects.toThrow(
      /Starting the renderer did not stop within 5000 ms/
    );
    expect(close).not.toHaveBeenCalled();

    arrive({ capture, close });
    await vi.waitFor(() => {
      expect(close).toHaveBeenCalledTimes(1);
    });
  });

  it("waits for an aborted capture to clean up, then closes the session", async () => {
    const steps: string[] = [];
    await expect(
      settle(
        request(async () => ({
          capture: async ({ signal }) => {
            await untilAborted(signal);
            await new Promise(resolve => {
              setTimeout(resolve, 1000);
            });
            steps.push("cleaned");
            throw new Error("stopped");
          },
          close: async () => {
            steps.push("closed");
          }
        }))
      )
    ).rejects.toThrow(
      /timed out after 20 ms\.\nNo files were written(?!.*Cleanup)/s
    );
    expect(steps).toEqual(["cleaned", "closed"]);
  });

  it("reports a failed or hung close without hiding the capture error", async () => {
    const crash = async () => {
      throw new Error("still running");
    };
    await expect(
      settle(request(async () => ({ capture, close: crash })))
    ).rejects.toThrow(/plugin "fake" did not close: still running/);
    await expect(
      settle(request(async () => ({ capture, close: hang })))
    ).rejects.toThrow(/did not close: It did not close within 5000 ms/);
    await expect(
      settle(
        request(async () => ({
          capture: async () => {
            throw new Error("crashed");
          },
          close: crash
        }))
      )
    ).rejects.toThrow(
      /"code": crashed[\s\S]*Cleanup also failed.*still running/
    );
  });

  it("opens again on the next call after startup failed", async () => {
    const open = vi.fn(async () => ({ capture, close: async () => {} }));
    open.mockRejectedValueOnce(new Error("no display"));
    await expect(materializeScreenshots(request(open))).rejects.toThrow(
      /no display/
    );
    const { assets } = await materializeScreenshots(request(open));
    expect(assets).toHaveLength(1);
    expect(open).toHaveBeenCalledTimes(2);
  });
});

describe("browserScreenshots", () => {
  function fakeBrowser(
    render: () => Promise<Uint8Array>,
    loading?: () => void
  ) {
    const context = {
      newPage: async () => ({}),
      close: vi.fn(async () => {})
    };
    const browser = {
      newContext: vi.fn(async () => context),
      close: vi.fn(async () => {})
    };
    const launch = vi.fn(async () => browser);
    const provider = browserScreenshots({
      scenes: examples,
      packages: ["playwright-core"],
      viewport: { width: 1, height: 1 },
      load: async () => {
        loading?.();
        return { chromium: { launch } };
      },
      render
    });

    return { browser, context, launch, provider };
  }
  const open = async (
    { provider }: ReturnType<typeof fakeBrowser>,
    signal = new AbortController().signal
  ) => provider.open(signal);
  const shot = (signal: AbortSignal) => ({
    plugin: "fake",
    theme: { id: "ocean", displayName: "Ocean" },
    example: examples[0]!,
    files: [],
    signal
  });

  it("does not launch a browser when startup was aborted", async () => {
    const controller = new AbortController();
    const fake = fakeBrowser(
      async () => png(1),
      () => {
        controller.abort(new Error("too slow"));
      }
    );
    await expect(open(fake, controller.signal)).rejects.toThrow("too slow");
    expect(fake.launch).not.toHaveBeenCalled();
  });

  it("closes the page's context as soon as a capture is aborted", async () => {
    const controller = new AbortController();
    const { promise, reject } = Promise.withResolvers<Uint8Array>();
    const fake = fakeBrowser(async () => promise);
    fake.context.close.mockImplementation(async () => {
      reject(new Error("context closed"));
    });
    const session = await open(fake);
    const result = session.capture(shot(controller.signal));
    result.catch(() => undefined);
    await vi.waitFor(() => {
      expect(fake.browser.newContext).toHaveBeenCalled();
    });
    controller.abort();

    await expect(result).rejects.toThrow();
    expect(fake.context.close).toHaveBeenCalledTimes(1);
  });

  it("closes the context after a render error and keeps that error first", async () => {
    const fake = fakeBrowser(async () => {
      throw new Error("no theme");
    });
    fake.context.close.mockRejectedValue(new Error("stuck"));
    const session = await open(fake);
    await expect(
      session.capture(shot(new AbortController().signal))
    ).rejects.toThrow("no theme\nCleanup also failed: stuck");
  });
});

describe("requestScreenshots", () => {
  const provider: ScreenshotProvider = {
    scenes: examples,
    open: async () => ({ capture, close: async () => {} })
  };

  it("expands scene ids and keeps their order beside custom examples", async () => {
    const seen = vi.fn(capture);
    await materializeScreenshots(
      generateDocuments({
        provider,
        screenshots: {
          capture: seen,
          examples: ["json", { id: "code", alt: "Mine" }, { id: "x", alt: "X" }]
        }
      })
    );
    expect(seen.mock.calls.map(([context]) => context.example)).toEqual([
      examples[1],
      { id: "code", alt: "Mine" },
      { id: "x", alt: "X" }
    ]);
  });

  it.each<[string, FakeOptions, RegExp]>([
    [
      "a result without themes",
      { provider, screenshots: true, members: [] },
      /has no themes to capture/
    ],
    ["no renderer", { screenshots: true }, /no built-in screenshot renderer/],
    ["no default scene", { screenshots: { capture } }, /at least one example/],
    [
      "an empty list",
      { provider, screenshots: { examples: [] } },
      /at least one example/
    ],
    [
      "an unknown scene",
      { provider, screenshots: { examples: [{ id: "css", alt: "CSS" }] } },
      /no built-in screenshot scene "css". Use "code" or "json"/
    ],
    [
      "an unknown scene id",
      { provider, screenshots: { examples: ["css"] } },
      /no built-in screenshot scene "css". Use "code" or "json"/
    ],
    [
      "a scene id without built-in scenes",
      { screenshots: { capture, examples: ["code"] } },
      /example "code" needs alt text. Pass \{ id, alt \}/
    ],
    [
      "a scene listed by id and by object",
      {
        provider,
        screenshots: { examples: ["code", { id: "CODE", alt: "Code" }] }
      },
      /more than once/
    ],
    [
      "an unsafe id",
      { screenshots: { capture, examples: [{ id: "../a", alt: "A" }] } },
      /must use only letters/
    ],
    [
      "missing alt text",
      { screenshots: { capture, examples: [{ id: "a", alt: " " }] } },
      /needs alt text/
    ],
    [
      "a duplicate id",
      {
        screenshots: {
          capture,
          examples: [
            { id: "a", alt: "A" },
            { id: "A", alt: "A" }
          ]
        }
      },
      /more than once/
    ],
    [
      "an invalid timeout",
      { provider, screenshots: { timeout: 0 } },
      /positive number of milliseconds/
    ],
    ...["", ".", "./", "../a", "a/../../b", "/a", "C:\\a", "a\\b"].map(
      (directory): [string, FakeOptions, RegExp] => [
        `directory ${JSON.stringify(directory)}`,
        { provider, screenshots: { directory } },
        /must be a relative path/
      ]
    )
  ])("rejects %s", (_name, options, message) => {
    expect(() => generateDocuments(options)).toThrow(message);
  });
});

describe("writeGeneratedDocuments with assets", () => {
  it("writes exact bytes, replaces them on rerun, and leaves other files", async () => {
    const dir = await tempDir();
    const images = join(dir, "out/screenshots/ocean");
    await mkdir(images, { recursive: true });
    await writeFile(join(images, "obsolete.png"), "keep");

    for (const red of [255, 200]) {
      const { documents, assets } = await materializeScreenshots(
        generateDocuments({
          screenshots: {
            examples: examples.slice(0, 1),
            capture: async () => png(red)
          }
        }),
        dir
      );
      const written = await writeGeneratedDocuments(documents, dir, assets);

      expect(written).toEqual([
        join(images, "code.png"),
        join(dir, "out/ocean.json"),
        join(dir, "out/INSTALL.md")
      ]);
      expect(await readFile(join(images, "code.png"))).toEqual(png(red));
    }

    expect((await readdir(images)).sort()).toEqual([
      "code.png",
      "obsolete.png"
    ]);
    const guide = await readFile(join(dir, "out/INSTALL.md"), "utf8");
    expect(guide.match(/## Screenshots/g)).toHaveLength(1);
  });
});
