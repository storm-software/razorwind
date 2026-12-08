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

import type { Schema, Tokens } from "@razorwind/core/schema";
import { describe, expect, it } from "vitest";
import {
  generateMermaidTheme,
  normalizeThemes,
  renderThemeJson
} from "../src/generate";
import mermaid, {
  flattenTokens,
  resolveTokenSets,
  toHexColor,
  type MermaidTheme
} from "../src/index";

const tokens = {
  color: {
    $type: "color",
    bg: {
      $value: {
        colorSpace: "srgb",
        components: [0.05, 0.05, 0.07],
        hex: "#0d0d12"
      }
    },
    fg: { $value: "#e8e8ed" },
    surface: { $value: "#1c1c24" },
    muted: { $value: "#6a6a7a" }
  }
} satisfies Tokens;

const spec = { components: {}, icons: {}, fonts: {}, tokens } as Schema;

const darkTheme: MermaidTheme = {
  name: "demo-dark",
  displayName: "Demo Dark",
  themeVariables: {
    darkMode: true,
    background: "#0d0d12",
    primaryColor: "#1c1c24",
    pie1: "#ff0000"
  }
};

function mapFromTokens(input: Schema): MermaidTheme[] {
  return resolveTokenSets(input.tokens).map(set => {
    const flat = flattenTokens(set.tokens);
    const color = (path: string) =>
      flat.find(token => token.path === path)?.cssValue;

    return {
      name: `demo-${set.id}`,
      themeVariables: {
        darkMode: set.id !== "light",
        background: color("color.bg"),
        primaryColor: color("color.surface"),
        primaryTextColor: color("color.fg"),
        lineColor: color("color.muted")
      }
    };
  });
}

describe("normalizeThemes", () => {
  it("accepts a single theme, array, or record", () => {
    expect(normalizeThemes(darkTheme)).toHaveLength(1);
    expect(
      normalizeThemes([darkTheme, { ...darkTheme, name: "demo-light" }])
    ).toHaveLength(2);
    expect(
      normalizeThemes({
        dark: darkTheme,
        light: { themeVariables: {} } as MermaidTheme
      }).map(theme => theme.name)
    ).toEqual(["demo-dark", "light"]);
  });

  it("rejects themes without name or themeVariables", () => {
    expect(() =>
      normalizeThemes([{ themeVariables: {} } as unknown as MermaidTheme])
    ).toThrow(/must be a MermaidTheme/);
    expect(() =>
      normalizeThemes({ bad: { name: "bad" } as unknown as MermaidTheme })
    ).toThrow(/must be a MermaidTheme/);
  });
});

describe("renderThemeJson", () => {
  it("writes a Mermaid base-theme config", () => {
    expect(JSON.parse(renderThemeJson(darkTheme))).toEqual({
      theme: "base",
      themeVariables: darkTheme.themeVariables
    });
  });

  it("converts CSS colors to hex and leaves other values alone", () => {
    const json = JSON.parse(
      renderThemeJson({
        name: "convert",
        themeVariables: {
          darkMode: true,
          primaryColor: "oklch(0.7 0.15 250)",
          secondaryColor: "rgb(13 13 18 / 0.5)",
          tertiaryColor: "hsl(200 50% 40%)",
          lineColor: "red",
          textColor: "#FFF",
          fontFamily: "Inter, sans-serif",
          fontSize: "16px",
          pieOpacity: 0.7
        },
        themeCSS: ".node rect { rx: 4px; }"
      })
    );

    expect(json).toEqual({
      theme: "base",
      themeVariables: {
        darkMode: true,
        primaryColor: "#4ba3f7",
        secondaryColor: "#0d0d1280",
        tertiaryColor: "#337799",
        lineColor: "#ff0000",
        textColor: "#ffffff",
        fontFamily: "Inter, sans-serif",
        fontSize: "16px",
        pieOpacity: 0.7
      },
      themeCSS: ".node rect { rx: 4px; }"
    });
  });
});

describe("toHexColor", () => {
  it("converts wide-gamut DTCG tokens via cssValue", () => {
    const [token] = flattenTokens({
      red: {
        $type: "color",
        $value: { colorSpace: "display-p3", components: [1, 0, 0] }
      }
    } as Tokens);

    expect(token!.cssValue).toBe("color(display-p3 1 0 0)");
    expect(toHexColor(token!.cssValue)).toBe("#ff0b0c");
  });
});

describe("mermaid plugin", () => {
  it("requires options and mapTheme", async () => {
    await expect(mermaid().generate!(spec, {} as never)).rejects.toThrow(
      /requires options/
    );
    expect(() => generateMermaidTheme(spec, {} as never)).toThrow(
      /requires options.mapTheme/
    );
  });

  it("maps tokens to theme files plus INSTALL.md", async () => {
    const documents = await mermaid({
      outputPath: "out/mermaid",
      mapTheme: mapFromTokens
    }).generate!(spec, {} as never);

    expect(Object.keys(documents).sort()).toEqual([
      "out/mermaid/INSTALL.md",
      "out/mermaid/demo-default.json"
    ]);
    expect(
      JSON.parse(
        documents["out/mermaid/demo-default.json"]!.chunks![0]!.content!
      )
    ).toEqual({
      theme: "base",
      themeVariables: {
        darkMode: true,
        background: "#0d0d12",
        primaryColor: "#1c1c24",
        primaryTextColor: "#e8e8ed",
        lineColor: "#6a6a7a"
      }
    });

    const install = documents["out/mermaid/INSTALL.md"]!.chunks![0]!.content;
    expect(install).toContain('import config from "./demo-default.json";');
    expect(install).toContain('config: {"theme":"base","themeVariables":{');
    expect(install).toContain(
      "mmdc -i diagram.mmd -o diagram.svg -c demo-default.json"
    );
  });

  it("emits one file per theme and dedupes file names", () => {
    const documents = generateMermaidTheme(
      {
        ...spec,
        tokens: { dark: tokens, light: tokens }
      } as Schema,
      { mapTheme: input => [...mapFromTokens(input), darkTheme, darkTheme] }
    );

    expect(Object.keys(documents).sort()).toEqual(
      [
        "mermaid-themes/INSTALL.md",
        "mermaid-themes/demo-dark-2.json",
        "mermaid-themes/demo-dark.json",
        "mermaid-themes/demo-dark-3.json",
        "mermaid-themes/demo-light.json"
      ].sort()
    );
  });

  it("uses a fixed fileName option", () => {
    const documents = generateMermaidTheme(spec, {
      fileName: "theme.json",
      mapTheme: () => darkTheme
    });

    expect(Object.keys(documents).sort()).toEqual([
      "mermaid-themes/INSTALL.md",
      "mermaid-themes/theme.json"
    ]);
    expect(
      documents["mermaid-themes/INSTALL.md"]!.chunks![0]!.content
    ).toContain('import config from "./theme.json";');
  });

  it("suffixes a fixed fileName shared by multiple themes", () => {
    const documents = generateMermaidTheme(spec, {
      fileName: "theme",
      mapTheme: () => [darkTheme, { ...darkTheme, name: "demo-light" }]
    });

    expect(Object.keys(documents).sort()).toEqual([
      "mermaid-themes/INSTALL.md",
      "mermaid-themes/theme-2.json",
      "mermaid-themes/theme.json"
    ]);
  });

  it("derives fileName from a function", () => {
    const documents = generateMermaidTheme(
      { ...spec, theme: "dark" } as Schema,
      {
        fileName: (theme, input) => `${input.theme}-${theme.name}.json`,
        mapTheme: () => darkTheme
      }
    );

    expect(documents["mermaid-themes/dark-demo-dark.json"]).toBeDefined();
  });

  it("writes fileName into each theme folder under splitThemes", () => {
    const [document] = Object.values(
      generateMermaidTheme(spec, {
        fileName: "theme.json",
        mapTheme: () => darkTheme
      })
    );
    const appendTheme = document!.meta!.data!.appendTheme as (
      path: string,
      theme: string
    ) => string;

    expect(appendTheme("mermaid-themes/theme.json", "darkDimmed")).toBe(
      "mermaid-themes/dark-dimmed/theme.json"
    );
  });

  it("uses installGuide when provided", () => {
    const documents = generateMermaidTheme(spec, {
      mapTheme: () => darkTheme,
      installGuide: "custom"
    });
    expect(documents["mermaid-themes/INSTALL.md"]!.chunks![0]!.content).toBe(
      "custom"
    );
  });
});
