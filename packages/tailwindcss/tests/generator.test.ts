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

import type { Schema } from "@razorwind/core/schema";
import { describe, expect, it } from "vitest";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import extract from "../src/extract";
import generate, {
  flattenThemeTokens,
  generateTailwindCss,
  renderTailwindCss,
  toThemeCssVar
} from "../src/generate";

const tokens = {
  color: {
    $type: "color",
    primary: {
      $value: {
        colorSpace: "srgb",
        components: [0, 0.4, 0.8],
        hex: "#0066cc"
      }
    },
    secondary: {
      $value: "#663399"
    }
  },
  spacing: {
    $type: "dimension",
    sm: { $value: { value: 0.5, unit: "rem" } }
  },
  radius: {
    $type: "dimension",
    DEFAULT: { $value: { value: 4, unit: "px" } },
    lg: { $value: { value: 12, unit: "px" } }
  }
} satisfies Schema["tokens"];

const spec = {
  components: {},
  icons: {},
  fonts: {},
  tokens
} as Schema;

describe("toThemeCssVar", () => {
  it("maps token paths onto Tailwind theme custom properties", () => {
    expect(toThemeCssVar("color.primary")).toBe("--color-primary");
    expect(toThemeCssVar("radius.DEFAULT")).toBe("--radius");
    expect(toThemeCssVar("radius.lg")).toBe("--radius-lg");
  });
});

describe("flattenThemeTokens / renderTailwindCss", () => {
  it("flattens DTCG tokens into @theme rows", () => {
    const flat = flattenThemeTokens(spec.tokens);
    expect(flat.map(token => token.cssVar)).toEqual(
      expect.arrayContaining([
        "--color-primary",
        "--color-secondary",
        "--spacing-sm",
        "--radius",
        "--radius-lg"
      ])
    );
    expect(flat.find(token => token.path === "color.primary")?.cssValue).toBe(
      "#0066cc"
    );
  });

  it("renders a Tailwind v4 CSS entry", () => {
    const css = renderTailwindCss(flattenThemeTokens(spec.tokens));
    expect(css).toContain(`@import "tailwindcss";`);
    expect(css).toContain("@theme {");
    expect(css).toContain("--color-primary: #0066cc;");
    expect(css).toContain("--spacing-sm: 0.5rem;");
    expect(css).toContain("--radius: 4px;");
  });

  it("configures Tailwind to prefix compiled CSS variables", () => {
    const css = renderTailwindCss(flattenThemeTokens(spec.tokens), {
      prefix: "storm"
    });

    expect(css).toContain(`@import "tailwindcss" prefix(storm);`);
    expect(css).toContain("--color-primary: #0066cc;");
    expect(css).not.toContain("--storm-color-primary: #0066cc;");
  });

  it("assigns reused tokens as CSS var() references", () => {
    const aliased = {
      color: {
        $type: "color",
        brand: { $value: "#0066cc" },
        accent: { $value: "{color.brand}" },
        border: {
          disabled: { $value: "{color.neutral.800}" }
        },
        neutral: {
          800: { $value: "#35373a" }
        }
      }
    } satisfies Schema["tokens"];

    const css = renderTailwindCss(flattenThemeTokens(aliased));
    expect(css).toContain("--color-accent: var(--color-brand);");
    expect(css).toContain("--color-border-disabled: var(--color-neutral-800);");
    expect(css).toContain("--color-neutral-800: #35373a;");
    expect(css).not.toContain("{color.");
  });

  it("formats multi-layer shadows as CSS box-shadow", () => {
    const shadowed = {
      shadow: {
        $type: "shadow",
        lg: {
          $value: [
            {
              color: {
                colorSpace: "srgb",
                components: [0, 0, 0],
                alpha: 0.1,
                hex: "#000000"
              },
              offsetX: { value: 0, unit: "px" },
              offsetY: { value: 10, unit: "px" },
              blur: { value: 15, unit: "px" },
              spread: { value: -3, unit: "px" }
            },
            {
              color: {
                colorSpace: "srgb",
                components: [0, 0, 0],
                alpha: 0.1,
                hex: "#000000"
              },
              offsetX: { value: 0, unit: "px" },
              offsetY: { value: 4, unit: "px" },
              blur: { value: 6, unit: "px" },
              spread: { value: -4, unit: "px" }
            }
          ]
        }
      }
    } satisfies Schema["tokens"];

    const css = renderTailwindCss(flattenThemeTokens(shadowed));
    expect(css).toContain(
      "--shadow-lg: 0px 10px 15px -3px #0000001a, 0px 4px 6px -4px #0000001a;"
    );
    expect(css).not.toContain("[object Object]");
  });
});

describe("Tailwind theme namespaces", () => {
  const typographic = {
    color: { $type: "color", ink: { $value: "#111111" } },
    "font-size": {
      $type: "dimension",
      sm: { $value: "1rem" },
      xxs: { $value: "0.75rem" }
    },
    "line-height": {
      $type: "number",
      sm: { $value: 1.25 },
      snug: { $value: 1.125 }
    },
    letterSpacing: { $type: "dimension", wide: { $value: "0.05em" } },
    "border-radius": {
      $type: "dimension",
      md: { $value: "0.375rem" },
      card: { $value: "{border-radius.md}" }
    },
    font: { weight: { $type: "fontWeight", bold: { $value: 700 } } },
    typography: {
      $type: "typography",
      body: {
        $value: { fontFamily: "Storm Sans", lineHeight: "{line-height.snug}" }
      },
      title: {
        $value: {
          fontFamily: ["Inter", "sans-serif"],
          fontSize: "2rem",
          lineHeight: 1.2
        }
      }
    }
  } satisfies Schema["tokens"];

  it("renames token groups, and references to them, onto Tailwind namespaces", () => {
    const css = renderTailwindCss(flattenThemeTokens(typographic));

    expect(css).toContain("--text-sm: 1rem;");
    expect(css).toContain("--leading-snug: 1.125;");
    expect(css).toContain("--tracking-wide: 0.05em;");
    expect(css).toContain("--radius-md: 0.375rem;");
    expect(css).toContain("--radius-card: var(--radius-md);");
    expect(css).toContain("--font-weight-bold: 700;");
    expect(css).not.toMatch(/--(font-size|line-height|border-radius)-/);
  });

  it("pairs a font size with the line height of the same name", () => {
    const css = renderTailwindCss(flattenThemeTokens(typographic));

    expect(css).toContain("--text-sm--line-height: var(--leading-sm);");
    expect(css).not.toContain("--text-xxs--line-height");
  });

  it("expands composite typography into font, text and leading variables", () => {
    const css = renderTailwindCss(flattenThemeTokens(typographic));

    expect(css).toContain("--font-body: Storm Sans;");
    expect(css).toContain("--leading-body: var(--leading-snug);");
    expect(css).toContain("--font-title: Inter, sans-serif;");
    expect(css).toContain("--text-title: 2rem;");
    expect(css).toContain("--text-title--line-height: 1.2;");
    expect(css).not.toContain("--typography");
  });

  it("resolves every reference and repeated color when outputReferences is false", () => {
    const css = renderTailwindCss(
      flattenThemeTokens(
        {
          ...typographic,
          color: {
            $type: "color",
            blue: { 500: { $value: "#0066cc" } },
            primary: { $value: "#0066cc" },
            link: { $value: "{color.primary}" }
          }
        },
        { outputReferences: false }
      )
    );

    expect(css).toContain("--color-primary: #0066cc;");
    expect(css).toContain("--color-link: #0066cc;");
    expect(css).toContain("--radius-card: 0.375rem;");
    expect(css).toContain("--leading-body: 1.125;");
    expect(css).toContain("--text-sm--line-height: 1.25;");
    expect(css).not.toContain("var(");
  });
});

describe("duplicate color reuse", () => {
  it("references the scale step for repeated colors", () => {
    const css = renderTailwindCss(
      flattenThemeTokens({
        color: {
          $type: "color",
          primary: { $value: "#0066CC" },
          blue: { 500: { $value: "#0066cc" } }
        }
      } as never)
    );

    expect(css).toContain("--color-blue-500: #0066cc;");
    expect(css).toContain("--color-primary: var(--color-blue-500);");
  });

  it("keeps literals when only one side has a dark override", () => {
    const css = renderTailwindCss(
      flattenThemeTokens({
        light: {
          color: {
            $type: "color",
            bg: { $value: "#ffffff" },
            card: { $value: "#ffffff" }
          }
        },
        dark: {
          color: {
            $type: "color",
            bg: { $value: "#000000" },
            ring: { $value: "#000000" }
          }
        }
      } as never)
    );

    expect(css).toContain("--color-card: #ffffff;");
    expect(css).toContain("--color-ring: var(--color-bg);");
  });
});

describe("tailwindcss extract plugin", () => {
  it("is a Razorwind Plugin", () => {
    const plugin = extract({});
    expect(plugin.name).toBe("tailwindcss:extract");
    expect(typeof plugin.extract).toBe("function");
  });

  it("leaves existing tokens untouched", async () => {
    const plugin = extract({});
    const existing = {
      color: { primary: { $type: "color", $value: "#000" } }
    };

    const result = await plugin.extract!(
      { tokens: existing, components: {}, icons: {}, fonts: {} },
      {
        cwd: process.cwd(),
        registryPath: process.cwd(),
        plugins: [plugin],
        envPaths: {
          data: "",
          config: "",
          cache: "",
          log: "",
          temp: "",
          home: ""
        }
      } as never
    );

    expect(result.tokens).toBe(existing);
  });
});

describe("tailwindcss generate plugin", () => {
  it("is a Razorwind Plugin", () => {
    const plugin = generate({ cssPath: "src/theme.css" });
    expect(plugin.name).toBe("tailwindcss:generate");
    expect(typeof plugin.generate).toBe("function");
  });

  it("generates Tailwind CSS from schema tokens", async () => {
    const plugin = generate({ cssPath: "src/theme.css" });
    const documents = await plugin.generate!(spec, {} as never);

    expect(Object.keys(documents)).toEqual(["src/theme.css", "src/INSTALL.md"]);
    const css = documents["src/theme.css"]?.chunks?.[0]?.content;
    expect(css).toContain(`@import "tailwindcss";`);
    expect(css).toContain("--color-primary: #0066cc;");
    expect(css).toContain("--radius-lg: 12px;");
  });

  it("generateTailwindCss mirrors the plugin generate output", async () => {
    const documents = await generateTailwindCss(spec, {
      cssPath: "out/app.css",
      includeImport: false
    });

    const css = documents["out/app.css"]?.chunks?.[0]?.content;
    expect(css).not.toContain(`@import "tailwindcss";`);
    expect(css).toContain("@theme {");
    expect(css).toContain("--color-secondary: #663399;");
    expect(documents["out/INSTALL.md"]).toBeDefined();
  });

  it("documents prefixed Tailwind utilities", async () => {
    const documents = await generateTailwindCss(spec, {
      cssPath: "out/app.css",
      prefix: "storm"
    });

    const install = documents["out/INSTALL.md"]?.chunks?.[0]?.content;
    expect(install).toContain("`storm:bg-primary`");
    expect(install).toContain('`@import "tailwindcss" prefix(storm)`');
  });

  it("emits Google Fonts imports and --font-role theme vars", async () => {
    const documents = await generateTailwindCss(
      {
        ...spec,
        fonts: {
          inter: {
            name: "inter",
            title: "Inter",
            source: "google",
            family: "Inter",
            role: "sans",
            weights: [400, 700],
            display: "swap"
          }
        }
      },
      { cssPath: "out/app.css", includeImport: true }
    );

    const css = documents["out/app.css"]?.chunks?.[0]?.content;
    expect(css).toContain(
      '@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap");'
    );
    expect(css).toContain("--font-sans:");
    expect(css.indexOf("@import url(")).toBeLessThan(
      css?.indexOf('@import "tailwindcss"') ?? -1
    );
  });

  it("uses the configured font asset CDN in local font src URLs", async () => {
    const plugin = generate({ cssPath: "out/app.css" });
    const documents = await plugin.generate!(
      {
        ...spec,
        fonts: {
          acme: {
            name: "acme",
            title: "Acme Sans",
            source: "local",
            files: [
              {
                path: "/workspace/fonts/Acme Sans.woff2",
                format: "woff2"
              }
            ]
          }
        }
      },
      { fontAssetsUrl: "https://cdn.acme.test/fonts" } as never
    );

    expect(documents["out/app.css"]?.chunks?.[0]?.content).toContain(
      'src: url("https://cdn.acme.test/fonts/acme/Acme%20Sans.woff2") format("woff2");'
    );
  });
});

describe("tailwindcss screenshots", () => {
  it("captures the generated file and links the image", async () => {
    const seen: unknown[] = [];
    const { documents, assets } = await materializeScreenshots(
      await generateTailwindCss(spec, {
        cssPath: "out/app.css",
        screenshots: {
          examples: [{ id: "card", alt: "Card" }],
          capture: async ({ theme, files }) => {
            seen.push([theme.member, files[0]!.path]);
            return Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
              "base64"
            );
          }
        }
      })
    );

    expect(seen).toEqual([[undefined, "out/app.css"]]);
    expect(assets.map(asset => asset.path)).toEqual([
      "out/screenshots/app/card.png"
    ]);
    const guide = documents["out/INSTALL.md"]!.chunks!.map(
      chunk => chunk.content
    ).join("");
    for (const { path } of assets) {
      expect(guide).toContain(`(./${path.replace(/^out\//, "")})`);
    }
  });
});
