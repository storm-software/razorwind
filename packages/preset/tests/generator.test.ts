import type { Plugin } from "@razorwind/core/plugin";
import type { Schema, Tokens } from "@razorwind/core/schema";
import cursorRules from "@razorwind/cursor-rules";
import { describe, expect, it, vi } from "vitest";
import { generatePluginDocuments } from "../../core/src/lib/generate";
import { uniquePlugins } from "../../core/src/lib/resolve-config";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import mermaid from "../../mermaid/src/index";
import scalar from "../../scalar/src/index";
import shellShock from "../../shell-shock/src/index";
import shiki from "../../shiki/src/index";
import zsh from "../../zsh/src/index";
import preset, {
  mapChromeTheme,
  mapCursorTheme,
  mapGhosttyTheme,
  mapMapLibreTheme,
  mapMermaidTheme,
  mapNotepadPlusPlusTheme,
  mapSandpackTheme,
  mapScalarTheme,
  mapShellShockTheme,
  mapShikiTheme,
  mapStorybookTheme,
  mapThunderbirdTheme,
  mapVivaldiTheme,
  mapVsceTheme,
  mapZedTheme,
  mapZshTheme,
  presetPlugin
} from "../src/index";

const tokens = {
  color: {
    bg: { $value: "#111111" },
    fg: { $value: "#eeeeee" }
  }
} satisfies Tokens;

const spec = {
  components: {},
  icons: {},
  fonts: {},
  tokens
} as Schema;

const theme = {
  name: "demo-dark",
  displayName: "Demo Dark",
  appearance: "dark" as const,
  primary: { background: "#111111", foreground: "#eeeeee" },
  secondary: { background: "#223344", foreground: "#445566" },
  success: "#44cc88",
  error: "#ee5566",
  warning: "#ffcc66",
  muted: "#778899",
  border: "#334455",
  selection: { background: "#223344" },
  cursor: "#ffffff"
};

function themePlugin(
  name: string,
  mapTheme?: (tokens: Tokens) => unknown
): Plugin {
  return {
    name,
    generate: input => ({
      [`${name}.json`]: {
        content: JSON.stringify(mapTheme?.(input.tokens as Tokens)),
        plugin: { name }
      }
    })
  };
}

describe("preset", () => {
  it("maps one shared theme to every selected plugin", async () => {
    const mapTheme = vi.fn(() => theme);
    const shiki = (options?: { mapTheme?: (tokens: Tokens) => unknown }) =>
      themePlugin("shiki", options?.mapTheme);
    const zsh = (options?: { mapTheme?: (tokens: Tokens) => unknown }) =>
      themePlugin("zsh", options?.mapTheme);
    const maplibre = (options?: { mapTheme?: (tokens: Tokens) => unknown }) =>
      themePlugin("maplibre", options?.mapTheme);

    const plugin = preset({ plugins: [shiki, zsh, maplibre], mapTheme });

    expect(plugin.name).toBe("preset");
    expect(plugin.plugins?.map(child => child.name)).toEqual([
      "shiki",
      "zsh",
      "maplibre"
    ]);
    expect(uniquePlugins([plugin]).map(child => child.name)).toEqual([
      "shiki",
      "zsh",
      "maplibre"
    ]);
    const shikiOutput = await plugin.plugins![0].generate!(spec, {} as never);
    expect(shikiOutput).toEqual(
      expect.objectContaining({
        "shiki.json": expect.objectContaining({
          content: JSON.stringify(mapShikiTheme(theme))
        })
      })
    );
    const zshOutput = await plugin.plugins![1].generate!(spec, {} as never);
    expect(zshOutput).toEqual(
      expect.objectContaining({
        "zsh.json": expect.objectContaining({
          content: JSON.stringify(mapZshTheme(theme))
        })
      })
    );
    const maplibreOutput = await plugin.plugins![2]!.generate!(
      spec,
      {} as never
    );
    expect(maplibreOutput).toEqual(
      expect.objectContaining({
        "maplibre.json": expect.objectContaining({
          content: JSON.stringify(mapMapLibreTheme(theme))
        })
      })
    );
    expect(mapTheme).toHaveBeenCalledTimes(1);
    expect(mapTheme).toHaveBeenCalledWith(tokens);
  });

  it("accepts target-specific plugin options", () => {
    const vsce = vi.fn(
      (options?: {
        name: string;
        publisher: string;
        mapTheme?: (tokens: Tokens) => unknown;
      }) => themePlugin("vsce", options?.mapTheme)
    );

    preset({
      plugins: [presetPlugin(vsce, { name: "demo", publisher: "acme" })],
      mapTheme: () => theme
    });

    expect(vsce).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "demo",
        publisher: "acme",
        mapTheme: expect.any(Function)
      })
    );
  });

  it("recreates plugins with another output path", async () => {
    const plugin = preset({
      plugins: [
        presetPlugin(cursorRules, { prefix: "acme", outputPath: "rules" })
      ],
      mapTheme: () => theme
    });
    const [child] = uniquePlugins([plugin]);

    expect(
      Object.keys(
        await child!.withOutputPath!("other").generate!(spec, {} as never)
      )
    ).toEqual(["other/acme-tokens-color.mdc"]);
    expect(Object.keys(await child!.generate!(spec, {} as never))).toEqual([
      "rules/acme-tokens-color.mdc"
    ]);
  });

  it("forwards screenshots to one plugin and keeps them with a new output path", async () => {
    const mapTheme = vi.fn(() => theme);
    const plugin = preset({
      plugins: [
        presetPlugin(shiki, {
          screenshots: {
            examples: [{ id: "app", alt: "App" }],
            // A 1x1 PNG.
            capture: async () =>
              Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                "base64"
              )
          }
        }),
        (options?: { mapTheme?: (tokens: Tokens) => unknown }) =>
          themePlugin("zsh", options?.mapTheme)
      ],
      mapTheme
    });
    const [shikiChild, zshChild] = uniquePlugins([plugin]);

    for (const [child, directory] of [
      [shikiChild!, "shiki-themes"],
      [shikiChild!.withOutputPath!("other"), "other"]
    ] as const) {
      const { documents, assets } = await materializeScreenshots({
        ...(await child.generate!(spec, {} as never)),
        ...(await zshChild!.generate!(spec, {} as never))
      });

      expect(assets.map(asset => asset.path)).toEqual([
        `${directory}/screenshots/demo-dark/app.png`
      ]);
      expect(
        documents[`${directory}/INSTALL.md`]!.chunks!.at(-1)!.content
      ).toContain("![Demo Dark — App](./screenshots/demo-dark/app.png)");
    }
    expect(mapTheme).toHaveBeenCalledTimes(1);
  });

  it("passes tokens to mapTheme for plugins that map the whole spec", async () => {
    const mapTheme = vi.fn((input: Tokens | Record<string, Tokens>) => {
      const { color } = input as typeof tokens;
      return {
        ...theme,
        primary: { background: color.bg.$value, foreground: color.fg.$value }
      };
    });
    const plugins = uniquePlugins([
      preset({ plugins: [shiki, mermaid, scalar, shellShock, zsh], mapTheme })
    ]);

    // One token tree is mapped once and shared by all five plugins.
    await generatePluginDocuments(spec, { plugins } as never);
    expect(mapTheme.mock.calls).toEqual([[tokens]]);

    // Split passes map each theme's tokens once.
    mapTheme.mockClear();
    const light = {
      color: { bg: { $value: "#fefefe" }, fg: { $value: "#010101" } }
    };
    const documents = await generatePluginDocuments(
      { ...spec, tokens: { dark: structuredClone(tokens), light } } as Schema,
      { plugins } as never
    );
    expect(mapTheme).toHaveBeenCalledTimes(2);
    expect(
      documents["shiki-themes/light/demo-dark.json"]!.chunks![0]!.content
    ).toContain("#fefefe");
  });

  it("runs plugins that do not use mapTheme", async () => {
    const mapTheme = vi.fn(() => theme);
    const plugin = preset({
      plugins: [presetPlugin(cursorRules, { prefix: "acme" })],
      mapTheme
    });

    const documents = await plugin.plugins![0]!.generate!(spec, {
      cwd: "/repo"
    } as never);

    expect(plugin.plugins![0]!.themeGeneration).toBe("combined");
    expect(Object.keys(documents)).toEqual([
      ".cursor/rules/acme-tokens-color.mdc"
    ]);
    expect(mapTheme).not.toHaveBeenCalled();
  });

  it("rejects plugins without a preset theme adapter", () => {
    const unsupported = (options?: {
      mapTheme?: (tokens: Tokens) => unknown;
    }) => themePlugin("unsupported", options?.mapTheme);
    const plugin = preset({ plugins: [unsupported], mapTheme: () => theme });

    expect(() => plugin.plugins![0].generate!(spec, {} as never)).toThrow(
      /no adapter for "unsupported"/
    );
  });

  it("requires mapTheme and at least one plugin", () => {
    expect(() => preset()).toThrow(/requires options.mapTheme/);
    expect(() => preset({ plugins: [], mapTheme: () => theme })).toThrow(
      /requires at least one plugin/
    );
  });

  it("exports adapters for every mapTheme output plugin", () => {
    const mappedThemes = [
      mapChromeTheme(theme),
      mapCursorTheme(theme),
      mapGhosttyTheme(theme),
      mapMapLibreTheme(theme),
      mapMermaidTheme(theme),
      mapNotepadPlusPlusTheme(theme),
      mapSandpackTheme(theme),
      mapScalarTheme(theme),
      mapShellShockTheme(theme),
      mapShikiTheme(theme),
      mapStorybookTheme(theme),
      mapThunderbirdTheme(theme),
      mapVivaldiTheme(theme),
      mapVsceTheme(theme),
      mapZedTheme(theme),
      mapZshTheme(theme)
    ];

    expect(mappedThemes).toHaveLength(16);
    expect(mapMapLibreTheme(theme)).toMatchObject({
      version: 8,
      name: "demo-dark",
      sources: {},
      layers: [
        {
          id: "background",
          type: "background",
          paint: { "background-color": "#111111" }
        }
      ]
    });
    expect(mapShellShockTheme(theme)).toMatchObject({
      name: "demo-dark",
      primary: theme.primary.foreground,
      secondary: theme.secondary.foreground,
      muted: theme.muted,
      border: theme.border,
      success: theme.success,
      warning: theme.warning,
      danger: theme.error,
      error: theme.error
    });
    expect(mapChromeTheme(theme).colors.frame).toBe(theme.primary.background);
    expect(mapMermaidTheme(theme).themeVariables).toMatchObject({
      darkMode: true,
      background: theme.primary.background,
      primaryColor: theme.secondary.background,
      primaryTextColor: theme.primary.foreground,
      lineColor: theme.muted
    });
    expect(mapScalarTheme(theme)).toMatchObject({
      name: "demo-dark",
      dark: {
        "color-1": theme.primary.foreground,
        "background-1": theme.primary.background,
        "border-color": theme.border,
        "color-red": theme.error
      }
    });
    expect(mapScalarTheme(theme).light).toBeUndefined();
    expect(mapStorybookTheme(theme).base).toBe(theme.appearance);
    expect(mapThunderbirdTheme(theme).gecko.id).toBe("demo-dark@razorwind");
    expect(mapZedTheme(theme).themes[0].style).toMatchObject({
      "editor.background": theme.primary.background
    });
  });
});
