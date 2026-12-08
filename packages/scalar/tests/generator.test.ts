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
import scalar, {
  flattenTokens,
  generateScalarTheme,
  normalizeThemes,
  renderThemeCss,
  resolveTokenSets,
  type ScalarTheme
} from "../src/index";

const palette = (bg: string, fg: string) =>
  ({
    color: {
      $type: "color",
      bg: { $value: bg },
      fg: { $value: fg },
      accent: { $value: "oklch(0.7 0.15 250)" }
    }
  }) satisfies Tokens;

const spec = {
  components: {},
  icons: {},
  fonts: {
    inter: { name: "inter", title: "Inter", source: "google", role: "sans" }
  },
  tokens: { light: palette("#ffffff", "#121212"), dark: palette("#0d0d12", "#e8e8ed") }
} as Schema;

const theme: ScalarTheme = {
  name: "demo",
  dark: { "background-1": "#0d0d12" }
};

/** Map a light/dark token record into one Scalar theme. */
function mapFromSchema(input: Schema): ScalarTheme {
  const mode = (id: string) => {
    const set = resolveTokenSets(input.tokens).find(s => s.id === id);
    const flat = flattenTokens(set?.tokens ?? {});
    const color = (path: string) =>
      flat.find(token => token.path === path)?.cssValue;

    return {
      "color-1": color("color.fg"),
      "color-accent": color("color.accent"),
      "background-1": color("color.bg"),
      "border-color": color("color.missing")
    };
  };

  return {
    name: "demo",
    displayName: "Demo",
    root: {
      font: Object.values(input.fonts).find(font => font.role === "sans")
        ?.title,
      radius: "6px"
    },
    light: mode("light"),
    dark: mode("dark")
  };
}

describe("normalizeThemes", () => {
  it("accepts a single theme, array, or record", () => {
    expect(normalizeThemes(theme)).toHaveLength(1);
    expect(normalizeThemes([theme, { ...theme, name: "b" }])).toHaveLength(2);
    expect(
      normalizeThemes({
        a: theme,
        b: { light: {} } as ScalarTheme
      }).map(t => t.name)
    ).toEqual(["demo", "b"]);
  });

  it("rejects themes without a name or variables", () => {
    expect(() =>
      normalizeThemes([{ dark: {} } as unknown as ScalarTheme])
    ).toThrow(/must be a ScalarTheme/);
    expect(() =>
      normalizeThemes({ bad: { name: "bad" } as ScalarTheme })
    ).toThrow(/must be a ScalarTheme/);
    expect(() =>
      normalizeThemes([{ name: "x", dark: "nope" } as unknown as ScalarTheme])
    ).toThrow(/must be a ScalarTheme/);
    expect(() => normalizeThemes("nope" as never)).toThrow(/theme record/);
  });
});

describe("renderThemeCss", () => {
  it("writes root, light, and dark blocks plus extra css", () => {
    expect(
      renderThemeCss({
        name: "full",
        root: { font: "Inter, sans-serif", bold: 600 },
        light: { "color-1": "#121212", "--custom": "1px", skipped: undefined },
        dark: { "code-keyword": "color(display-p3 1 0 0)", empty: "" },
        css: "  .scalar-sidebar-search-shortcut { display: none; }\n"
      })
    ).toBe(`:root,
:host {
  --scalar-font: Inter, sans-serif;
  --scalar-bold: 600;
}

.light-mode {
  --scalar-color-1: #121212;
  --custom: 1px;
}

.dark-mode {
  --scalar-code-keyword: color(display-p3 1 0 0);
}

.scalar-sidebar-search-shortcut { display: none; }
`);
  });

  it("omits empty sections", () => {
    expect(renderThemeCss(theme)).toBe(
      ".dark-mode {\n  --scalar-background-1: #0d0d12;\n}\n"
    );
  });
});

describe("scalar plugin", () => {
  it("requires options and mapTheme", async () => {
    await expect(scalar().generate!(spec, {} as never)).rejects.toThrow(
      /requires options/
    );
    expect(() => generateScalarTheme(spec, {} as never)).toThrow(
      /requires options.mapTheme/
    );
    expect(() => generateScalarTheme(spec, { mapTheme: () => [] })).toThrow(
      /returned no themes/
    );
  });

  it("maps the schema to a stylesheet plus INSTALL.md", async () => {
    const documents = await scalar({
      outputPath: "out/scalar",
      mapTheme: mapFromSchema
    }).generate!(spec, {} as never);

    expect(Object.keys(documents).sort()).toEqual([
      "out/scalar/INSTALL.md",
      "out/scalar/demo.css"
    ]);
    expect(documents["out/scalar/demo.css"]!.chunks![0]!.content).toBe(
      `:root,
:host {
  --scalar-font: Inter;
  --scalar-radius: 6px;
}

.light-mode {
  --scalar-color-1: #121212;
  --scalar-color-accent: oklch(0.7 0.15 250);
  --scalar-background-1: #ffffff;
}

.dark-mode {
  --scalar-color-1: #e8e8ed;
  --scalar-color-accent: oklch(0.7 0.15 250);
  --scalar-background-1: #0d0d12;
}
`
    );

    const install = documents["out/scalar/INSTALL.md"]!.chunks![0]!.content;
    expect(install).toContain("- `demo.css` — Demo");
    expect(install).toContain('customCss: readFileSync("./demo.css", "utf8")');
    expect(install).toContain('"theme": "./demo.css"');
  });

  it("dedupes file names and honors fileName", () => {
    expect(
      Object.keys(
        generateScalarTheme(spec, { mapTheme: () => [theme, theme] })
      ).sort()
    ).toEqual([
      "scalar-themes/INSTALL.md",
      "scalar-themes/demo-2.css",
      "scalar-themes/demo.css"
    ]);
    expect(
      Object.keys(
        generateScalarTheme(spec, {
          fileName: (t, input) => `${input.fonts.inter!.name}-${t.name}.css`,
          mapTheme: () => theme
        })
      )
    ).toContain("scalar-themes/inter-demo.css");
  });

  it("writes fileName into each theme folder under splitThemes", () => {
    const [document] = Object.values(
      generateScalarTheme(spec, { fileName: "theme", mapTheme: () => theme })
    );
    const appendTheme = document!.meta!.data!.appendTheme as (
      path: string,
      theme: string
    ) => string;

    expect(appendTheme("scalar-themes/theme.css", "darkDimmed")).toBe(
      "scalar-themes/dark-dimmed/theme.css"
    );
  });

  it("uses installGuide when provided", () => {
    const documents = generateScalarTheme(spec, {
      mapTheme: () => theme,
      installGuide: "custom"
    });
    expect(documents["scalar-themes/INSTALL.md"]!.chunks![0]!.content).toBe(
      "custom"
    );
  });
});
