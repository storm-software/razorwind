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
import {
  flattenTokens,
  isPaletteGroup,
  resolveTokenCategory,
  toTokenKey
} from "../src/flatten";
import { formatTokenValue, toTamaguiValue } from "../src/format";
import { generateTamaguiConfig, renderTamaguiConfig } from "../src/generate";
import tamagui from "../src/index";
import type { TamaguiPluginOptions } from "../src/types";

const tokens = {
  color: {
    $type: "color",
    primary: {
      $value: {
        colorSpace: "srgb",
        components: [0, 0.4, 0.8],
        hex: "#0066cc"
      },
      $description: "Brand primary"
    },
    secondary: {
      $value: "#663399"
    },
    background: {
      accent: { $value: "#0066cc" },
      "accent-subtle": { $value: "#003d7a" }
    },
    blue1: { $value: "#e6f0ff" },
    blue2: { $value: "#cce0ff" },
    blue3: { $value: "#99c2ff" },
    blue4: { $value: "#66a3ff" },
    blue5: { $value: "#3385ff" },
    blue6: { $value: "#0066cc" },
    blue7: { $value: "#0052a3" },
    blue8: { $value: "#003d7a" },
    blue9: { $value: "#002952" },
    blue10: { $value: "#001429" },
    blue11: { $value: "#000a14" },
    blue12: { $value: "#00050a" }
  },
  spacing: {
    $type: "dimension",
    sm: { $value: { value: 8, unit: "px" } },
    md: { $value: { value: 0.5, unit: "rem" } }
  },
  radius: {
    $type: "dimension",
    DEFAULT: { $value: { value: 4, unit: "px" } },
    lg: { $value: { value: 12, unit: "px" } }
  },
  size: {
    $type: "dimension",
    sm: { $value: { value: 32, unit: "px" } }
  },
  zIndex: {
    $type: "number",
    modal: { $value: 1000 }
  }
} satisfies Schema["tokens"];

const spec = {
  components: {},
  icons: {},
  fonts: {},
  tokens
} as Schema;

function renderConfig(
  schema: Schema,
  options: TamaguiPluginOptions = {},
  extraFonts?: Schema["fonts"]
): string {
  return renderTamaguiConfig(
    extraFonts ? { ...schema, fonts: extraFonts } : schema,
    flattenTokens(schema.tokens),
    options
  );
}

function createFontBlock(content: string, varName: string): string {
  const start = content.indexOf(`const ${varName} = createFont(`);
  expect(start).toBeGreaterThan(-1);
  const end = content.indexOf("});", start);

  return content.slice(start, end);
}

function extractBalancedObject(
  content: string,
  openBraceIndex: number
): string {
  let depth = 0;

  for (let i = openBraceIndex; i < content.length; i++) {
    const ch = content[i];
    if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return content.slice(openBraceIndex, i + 1);
      }
    }
  }

  return "";
}

function objectProperty(source: string, key: string): string {
  const escaped = key.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|\\n)\\s*${escaped}:\\s*\\{`);
  const match = pattern.exec(source);
  if (!match) {
    return "";
  }

  const brace = source.indexOf("{", match.index + match[0].length - 1);

  return brace < 0 ? "" : extractBalancedObject(source, brace);
}

function createThemeBlock(content: string, name: string): string {
  if (name === "light" || name === "dark") {
    const base = objectProperty(content, "base");
    const extra = objectProperty(base, "extra");

    return objectProperty(extra, name);
  }

  const nested = /^(light|dark)_(.+)$/.exec(name);
  if (!nested) {
    return "";
  }

  const scheme = nested[1];
  const child = nested[2];
  if (!scheme || !child) {
    return "";
  }
  if (child === "accent") {
    const accent = objectProperty(content, "accent");
    const extra = objectProperty(accent, "extra");
    const block = objectProperty(extra, scheme);
    if (block) {
      return block;
    }
  }

  const extrasConst = content.indexOf("const childThemeExtras");
  if (extrasConst < 0) {
    return "";
  }

  const extrasAssign = content.indexOf("= {", extrasConst);
  if (extrasAssign < 0) {
    return "";
  }

  const extras = extractBalancedObject(content, extrasAssign + 2);
  const schemeObj = objectProperty(extras, scheme);

  return objectProperty(schemeObj, child);
}

function tokensSource(content: string): string {
  const start = content.indexOf("const tokens = createTokens(");
  if (start < 0) {
    return "";
  }

  const end = content.indexOf("\nconst ", start + 1);

  return end < 0 ? content.slice(start) : content.slice(start, end);
}

describe("format helpers", () => {
  it("formats DTCG color values to hex", () => {
    expect(
      formatTokenValue(
        {
          colorSpace: "srgb",
          components: [0, 0.4, 0.8],
          hex: "#0066cc"
        },
        "color"
      )
    ).toBe("#0066cc");
  });

  it("converts dimensions into Tamagui numbers", () => {
    expect(toTamaguiValue({ value: 8, unit: "px" }, "dimension")).toBe(8);
    expect(toTamaguiValue({ value: 0.5, unit: "rem" }, "dimension")).toBe(8);
  });

  it("formats shadow objects as CSS box-shadow strings", () => {
    expect(
      toTamaguiValue(
        {
          color: { hex: "#000000", alpha: 0.05 },
          offsetX: { value: 0, unit: "px" },
          offsetY: { value: 1, unit: "px" },
          blur: { value: 0, unit: "px" },
          spread: { value: 0, unit: "px" },
          inset: true
        },
        "shadow"
      )
    ).toBe("inset 0px 1px 0px 0px #0000000d");
  });
});

describe("flattenTokens", () => {
  it("maps paths onto Tamagui categories and keys", () => {
    expect(resolveTokenCategory("color.primary", "color")).toBe("color");
    expect(resolveTokenCategory("spacing.sm", "dimension")).toBe("space");
    expect(resolveTokenCategory("inset.sm", "dimension")).toBe("space");
    expect(resolveTokenCategory("font-size.sm", "dimension")).toBe("fontSize");
    expect(resolveTokenCategory("font-weight.bold", "fontWeight")).toBe(
      "fontWeight"
    );
    expect(resolveTokenCategory("size.sm", "dimension")).toBe("size");
    expect(resolveTokenCategory("inset-shadow.xs", "shadow")).toBe(
      "insetShadow"
    );
    expect(resolveTokenCategory("drop-shadow.sm", "shadow")).toBe("dropShadow");
    expect(resolveTokenCategory("text-shadow.md", "shadow")).toBe("textShadow");
    expect(resolveTokenCategory("shadow.2xs", "shadow")).toBe("shadow");
    expect(toTokenKey("font-size.sm")).toBe("sm");
    expect(toTokenKey("font-weight.bold")).toBe("bold");
    expect(toTokenKey("inset-shadow.2xs")).toBe("2xs");
    expect(toTokenKey("drop-shadow.lg")).toBe("lg");
    expect(toTokenKey("radius.DEFAULT")).toBe("true");
    expect(toTokenKey("color.blue1")).toBe("blue1");
    expect(toTokenKey("color.blue.1")).toBe("blue1");
    expect(toTokenKey("color.background.accent")).toBe("backgroundAccent");
    expect(toTokenKey("color.background.accent-subtle")).toBe(
      "backgroundAccentSubtle"
    );
    expect(toTokenKey("color.foreground.on-primary")).toBe(
      "foregroundOnPrimary"
    );
    expect(toTokenKey("color.button.accent-ghost.background")).toBe(
      "buttonAccentGhostBackground"
    );

    const flat = flattenTokens(spec.tokens);
    expect(flat.map(token => token.path)).toEqual(
      expect.arrayContaining([
        "color.primary",
        "color.blue1",
        "color.background.accent",
        "color.background.accent-subtle",
        "spacing.sm",
        "radius.DEFAULT",
        "size.sm",
        "zIndex.modal"
      ])
    );

    expect(flat.find(token => token.path === "color.primary")?.cssValue).toBe(
      "#0066cc"
    );
    expect(flat.find(token => token.path === "spacing.sm")?.tamaguiValue).toBe(
      8
    );
    expect(flat.find(token => token.path === "radius.DEFAULT")?.tokenKey).toBe(
      "true"
    );
    expect(
      flat.find(token => token.path === "color.background.accent-subtle")
        ?.tokenKey
    ).toBe("backgroundAccentSubtle");
  });

  it("captures token theme properties as childTheme without clobbering the set id", () => {
    const themed = {
      light: {
        color: {
          $type: "color",
          danger: {
            $value: "{color.red.7}",
            theme: "danger"
          },
          warning: {
            $value: "{color.yellow.4}",
            $theme: "warning"
          }
        }
      }
    };

    const flat = flattenTokens(themed);
    expect(flat.find(token => token.path === "color.danger")).toMatchObject({
      theme: "light",
      childTheme: "danger"
    });
    expect(flat.find(token => token.path === "color.warning")).toMatchObject({
      theme: "light",
      childTheme: "warning"
    });
  });

  it("inherits theme from an ancestor group", () => {
    const themed = {
      color: {
        $type: "color",
        accent: {
          theme: "accent",
          foreground: { $value: "#00ccaa" },
          background: { $value: "#003d33" }
        }
      }
    };

    const flat = flattenTokens(themed);
    expect(
      flat.find(token => token.path === "color.accent.foreground")?.childTheme
    ).toBe("accent");
    expect(
      flat.find(token => token.path === "color.accent.background")?.childTheme
    ).toBe("accent");
  });

  it("captures theme properties on shadow tokens", () => {
    const themed = {
      light: {
        ring: {
          primary: {
            $type: "shadow",
            $value: {
              color: "#0066cc",
              offsetX: { value: 0, unit: "px" },
              offsetY: { value: 0, unit: "px" },
              blur: { value: 0, unit: "px" },
              spread: { value: 3, unit: "px" }
            },
            theme: "primary"
          }
        },
        shadow: {
          accent: {
            $type: "shadow",
            $value: {
              color: "#00ccaa",
              offsetX: { value: 0, unit: "px" },
              offsetY: { value: 1, unit: "px" },
              blur: { value: 2, unit: "px" },
              spread: { value: 0, unit: "px" }
            },
            theme: "accent"
          }
        }
      }
    };

    const flat = flattenTokens(themed);
    expect(flat.find(token => token.path === "ring.primary")).toMatchObject({
      theme: "light",
      childTheme: "primary",
      category: "shadow"
    });
    expect(flat.find(token => token.path === "shadow.accent")).toMatchObject({
      theme: "light",
      childTheme: "accent",
      category: "shadow"
    });
  });
});

describe("tamagui plugin", () => {
  it("is a Razorwind Plugin", () => {
    const plugin = tamagui({});
    expect(plugin.name).toBe("tamagui");
    expect(plugin).toEqual(
      expect.objectContaining({ themeGeneration: "combined" })
    );
    expect(typeof plugin.generate).toBe("function");
  });

  it("generates a Tamagui config from schema tokens", async () => {
    const plugin = tamagui({ outputPath: "src/tamagui.config.ts" });
    const documents = await plugin.generate!(spec, {} as never);

    expect(Object.keys(documents)).toEqual([
      "src/tamagui.config.ts",
      "src/INSTALL.md"
    ]);
    const content = documents["src/tamagui.config.ts"]?.chunks?.[0]?.content;
    expect(content).not.toContain("createV5Theme");
    expect(content).not.toContain('@tamagui/config/v5"');
    expect(content).not.toContain("defaultConfig");
    expect(content).toContain(
      `import { animations } from "@tamagui/config/v5-css"`
    );
    expect(content).toContain(
      `import { createThemes } from "@tamagui/theme-builder"`
    );
    expect(content).toContain(`from "@tamagui/core"`);
    expect(content).toContain("createTamagui");
    expect(content).toContain("createTokens");
    expect(content).toContain("createThemes");
    expect(content).toContain("createTokens({");
    expect(content).toContain('primary: "#0066cc"');
    expect(content).toContain("backgroundAccent:");
    expect(content).toContain("backgroundAccentSubtle:");
    expect(content).not.toContain("backgroundaccent");
    expect(content).not.toContain("backgroundaccent-subtle");
    expect(content).not.toContain('"colorSpace"');
    expect(content).toContain("sm: 8");
    expect(content).toContain("true: 4");
    expect(content).toContain("const themes = createThemes(");
    expect(content).toContain("extra:");
    expect(content).not.toContain("childrenThemes:");
    expect(content).not.toContain("getTheme:");
    expect(content).not.toContain("createTheme(");
    expect(content).toContain("export const config = createTamagui({");
    expect(content).toContain('declare module "@tamagui/core"');
  });

  it("merges defaultConfig when useDefaultConfig is true", async () => {
    const plugin = tamagui({
      outputPath: "src/tamagui.config.ts",
      useDefaultConfig: true
    });
    const documents = await plugin.generate!(spec, {} as never);
    const content = documents["src/tamagui.config.ts"]?.chunks?.[0]?.content;

    expect(content).toContain(
      `import { defaultConfig } from "@tamagui/config/v5"`
    );
    expect(content).not.toContain("createV5Theme");
    expect(content).toContain("...defaultConfig");
  });

  it("generateTamaguiConfig mirrors the plugin generate output", () => {
    const documents = generateTamaguiConfig(spec, {
      outputPath: "out/tamagui.config.ts",
      animations: false
    });

    const content = documents["out/tamagui.config.ts"]?.chunks?.[0]?.content;
    expect(content).not.toContain(`from "@tamagui/config/v5"`);
    expect(content).not.toContain("createV5Theme");
    expect(content).toContain("createThemes");
    expect(content).not.toContain("createTheme(");
    expect(content).not.toContain("defaultConfig");
    expect(content).not.toContain("animations");
    expect(content).toContain("createTokens({");
    expect(documents["out/INSTALL.md"]).toBeDefined();
  });

  it("renderTamaguiConfig can omit type augmentation", () => {
    const content = renderConfig(spec, {
      includeTypeAugmentation: false
    });
    expect(content).not.toContain("declare module");
  });

  it("renders a v3 config with flat-value settings and module augmentation", () => {
    const content = renderConfig(spec, { target: "v3" });

    expect(content).toContain(
      'import { createTamagui, px, isWeb, createTokens } from "tamagui";'
    );
    expect(content).not.toContain("@tamagui/constants");
    expect(content).toContain('settings: { styleValueSyntax: "string" }');
    expect(content).not.toContain("legacyConditionObjects");
    expect(content).toContain('declare module "tamagui"');
    expect(content).not.toContain('declare module "@tamagui/core"');
  });

  it("merges imported v3 settings after the imported config", () => {
    const content = renderConfig(spec, {
      target: "v3",
      importConfig: "./default-config"
    });

    expect(content).toContain("...userConfig");
    expect(content).toContain("...(userConfig.settings ?? {})");
    expect(content).toContain(
      "export const config: ReturnType<typeof createTamagui> = createTamagui({"
    );
    expect(content).toContain("tokens: typeof tokens;");
    expect(content).toContain("themes: typeof themes;");
    expect(content.indexOf("...userConfig")).toBeLessThan(
      content.indexOf("  settings: {")
    );
    expect(content.match(/\bsettings:/gu)).toHaveLength(1);
  });

  it("imports and augments a custom tamagui module", () => {
    const content = renderConfig(spec, {
      target: "v3",
      tamaguiModule: "@tamagui/core"
    });

    expect(content).toContain(
      'import { createTamagui, px, isWeb, createTokens } from "@tamagui/core";'
    );
    expect(content).toContain('declare module "@tamagui/core"');
    expect(content).not.toContain('from "tamagui"');
  });

  it("documents bare-token style props for the v3 target", () => {
    const documents = generateTamaguiConfig(spec, { target: "v3" });
    const install = documents["INSTALL.md"]?.chunks?.[0]?.content ?? "";

    expect(install).toContain('color="primary"');
    expect(install).toContain('padding="sm"');
    expect(install).not.toContain('color="$primary"');
  });

  it("falls back to spec.fonts without font tokens", () => {
    const content = renderConfig(
      spec,
      { useDefaultConfig: false, animations: false },
      {
        inter: {
          name: "inter",
          title: "Inter",
          source: "google",
          family: "Inter",
          role: "sans"
        }
      }
    );

    expect(content).toContain("createFont");
    expect(content).toContain("isWeb");
    expect(content).toContain("bodyFont");
    expect(content).toContain("fonts: {");
    expect(content).toContain("body: bodyFont");
  });

  it("uses font-size tokens instead of the default font size scale", () => {
    const content = renderConfig(
      {
        components: {},
        icons: {},
        fonts: {},
        tokens: {
          font: {
            $type: "fontFamily",
            sans: { $value: ["Inter", "system-ui", "sans-serif"] }
          },
          "font-size": {
            $type: "dimension",
            sm: { $value: { value: 0.875, unit: "rem" } },
            DEFAULT: { $value: { value: 1, unit: "rem" } },
            lg: { $value: { value: 1.25, unit: "rem" } }
          }
        }
      } as Schema,
      {
        useDefaultConfig: false,
        animations: false,
        includeTypeAugmentation: false
      }
    );

    const body = createFontBlock(content, "bodyFont");
    expect(body).toContain("sm: 14");
    expect(body).toContain("true: 16");
    expect(body).toContain("lg: 20");
    expect(body).not.toContain("1: 12");
    expect(body).not.toContain("10: 48");
  });

  it("emits only spec fonts that are defined by font-family tokens", () => {
    const content = renderConfig(
      {
        ...spec,
        tokens: {
          ...spec.tokens,
          font: {
            $type: "fontFamily",
            stormSans: { $value: "Storm Sans" }
          }
        }
      } as Schema,
      { useDefaultConfig: false, animations: false },
      {
        stormSans: {
          name: "stormSans",
          title: "Storm Sans",
          source: "google",
          family: "Storm Sans",
          role: "stormSans"
        },
        stormSerif: {
          name: "stormSerif",
          title: "Storm Serif",
          source: "google",
          family: "Storm Serif"
        }
      }
    );

    expect(content).toContain('"storm-sans": stormSansFont');
    expect(content).not.toContain("stormSerifFont");
    expect(content).not.toContain("Storm Serif");
    expect(content).not.toContain("stormSans: stormSansFont");
  });

  it("emits createFont from typography tokens", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        font: {
          $type: "fontFamily",
          sans: { $value: ["Inter", "system-ui", "sans-serif"] },
          mono: { $value: ["JetBrains Mono", "ui-monospace", "monospace"] }
        },
        fontWeight: {
          $type: "fontWeight",
          regular: { $value: 400 },
          bold: { $value: 700 }
        },
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "{font.sans}",
              fontSize: { value: 1, unit: "rem" },
              fontWeight: "{fontWeight.regular}",
              lineHeight: 1.5,
              letterSpacing: { value: 0, unit: "px" }
            }
          },
          heading: {
            $value: {
              fontFamily: "{font.sans}",
              fontSize: { value: 1.5, unit: "rem" },
              fontWeight: "{fontWeight.bold}",
              lineHeight: 1.25,
              letterSpacing: { value: -0.02, unit: "rem" }
            }
          },
          body_cn: {
            $value: {
              fontFamily: "Noto Sans SC, sans-serif",
              fontSize: { value: 1, unit: "rem" },
              fontWeight: 400,
              lineHeight: 1.5
            }
          }
        }
      }
    } as Schema;

    const flat = flattenTokens(spec.tokens);
    expect(flat.find(token => token.path === "typography.body")?.type).toBe(
      "typography"
    );
    expect(flat.find(token => token.path === "fontWeight.bold")?.category).toBe(
      "fontWeight"
    );

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).toContain("createFont");
    expect(content).toContain("const bodyFont = createFont({");
    expect(content).toContain("const headingFont = createFont({");
    expect(content).toContain("const body_cnFont = createFont({");
    expect(content).toContain("body: bodyFont");
    expect(content).toContain("heading: headingFont");
    expect(content).toContain("body_cn: body_cnFont");
    expect(content).toContain("mono: monoFont");
    expect(content).toContain("Inter, system-ui, sans-serif");
    expect(content).toContain("Noto Sans SC, sans-serif");
    expect(content).toContain("JetBrains Mono, ui-monospace, monospace");
    expect(content).toContain("true: 16");
    expect(content).toContain("true: 24");
    expect(content).toContain('true: "400"');
    expect(content).toContain('true: "700"');
    expect(content).toContain("true: -0.32");
    expect(content).not.toContain('"fontFamily"');
    expect(content).not.toContain("[object Object]");

    const body = createFontBlock(content, "bodyFont");
    const heading = createFontBlock(content, "headingFont");
    expect(body).toContain("true: 16");
    expect(body).toContain("true: 24");
    expect(body).toContain('true: "400"');
    expect(heading).toContain("true: 24");
    expect(heading).toContain("true: 30");
    expect(heading).toContain('true: "700"');
    expect(heading).not.toContain("true: 16");
    expect(body).not.toContain("true: 30");
  });

  it("scales a unitless line height across the size scale when the typography token has no font size", () => {
    const spec = {
      fonts: {},
      tokens: {
        "font-size": {
          $type: "dimension",
          sm: { $value: { value: 16, unit: "px" } },
          md: { $value: { value: 18, unit: "px" } }
        },
        "line-height": {
          $type: "number",
          snug: { $value: 1.125 }
        },
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "Inter",
              lineHeight: "{line-height.snug}"
            }
          }
        }
      }
    } as Schema;

    const body = createFontBlock(
      renderConfig(spec, {
        useDefaultConfig: false,
        animations: false,
        includeTypeAugmentation: false
      }),
      "bodyFont"
    );

    expect(body).toContain("md: 20.25");
    expect(body).toContain("sm: 18");
    expect(body).toContain("snug: 18");
    expect(body).toContain("true: 18");
    expect(body).not.toContain("1.125");
  });

  it("keeps each typography token as its own font with that token's metrics", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        "font-size": {
          $type: "dimension",
          xs: { $value: { value: 0.75, unit: "rem" } },
          md: { $value: { value: 1, unit: "rem" } },
          lg: { $value: { value: 1.125, unit: "rem" } },
          "5xl": { $value: { value: 3, unit: "rem" } }
        },
        "font-weight": {
          $type: "fontWeight",
          light: { $value: 300 },
          normal: { $value: 400 },
          semibold: { $value: 600 }
        },
        "line-height": {
          xs: { $type: "number", $value: 1.333333 },
          md: { $type: "number", $value: 1.5 },
          lg: { $type: "number", $value: 1.555556 },
          "5xl": { $type: "number", $value: 1 }
        },
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "Space Grotesk",
              fontWeight: "{font-weight.light}",
              fontSize: "{font-size.md}",
              lineHeight: "{line-height.md}"
            }
          },
          "heading-md": {
            $value: {
              fontFamily: "Space Grotesk",
              fontWeight: "{font-weight.semibold}",
              fontSize: "{font-size.lg}",
              lineHeight: "{line-height.lg}"
            }
          },
          "heading-sm": {
            $value: {
              fontFamily: "Space Grotesk",
              fontWeight: "{font-weight.semibold}",
              fontSize: "{font-size.md}",
              lineHeight: "{line-height.md}"
            }
          },
          "display-lg": {
            $value: {
              fontFamily: "Permanent Marker",
              fontWeight: "{font-weight.normal}",
              fontSize: "{font-size.5xl}",
              lineHeight: "{line-height.5xl}"
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).toContain("body: bodyFont");
    expect(content).toContain('"heading-md": headingMdFont');
    expect(content).toContain('"heading-sm": headingSmFont');
    expect(content).toContain('"display-lg": displayLgFont');

    const body = createFontBlock(content, "bodyFont");
    const headingMd = createFontBlock(content, "headingMdFont");
    const headingSm = createFontBlock(content, "headingSmFont");
    const displayLg = createFontBlock(content, "displayLgFont");

    expect(body).toContain("true: 16");
    expect(body).toContain("md: 16");
    expect(body).toContain("true: 24");
    expect(body).toContain('true: "300"');
    expect(body).toContain('light: "300"');
    expect(body).not.toContain('"5xl"');
    expect(body).not.toContain("true: 48");

    expect(headingMd).toContain("true: 18");
    expect(headingMd).toContain("lg: 18");
    expect(headingMd).toContain("true: 28");
    expect(headingMd).toContain('true: "600"');
    expect(headingMd).toContain('semibold: "600"');
    expect(headingMd).not.toContain('"5xl"');
    expect(headingMd).not.toContain('true: "300"');

    expect(headingSm).toContain("true: 16");
    expect(headingSm).toContain('true: "600"');
    expect(headingSm).not.toContain('true: "300"');
    expect(headingSm).not.toContain("true: 18");

    expect(displayLg).toContain("true: 48");
    expect(displayLg).toContain('"5xl": 48');
    expect(displayLg).toContain('true: "400"');
    expect(displayLg).toContain("Permanent Marker");
    expect(displayLg).not.toContain("Space Grotesk");
  });

  it("maps nested typography language segments onto FontLanguage keys", () => {
    const nested = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        typography: {
          $type: "typography",
          body: {
            cn: {
              $value: {
                fontFamily: "Inter-CN",
                fontSize: { value: 16, unit: "px" }
              }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(nested, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).toContain("const body_cnFont = createFont({");
    expect(content).toContain("body_cn: body_cnFont");
    expect(content).toContain("Inter-CN");
  });

  it("merges spec.fonts face data into typography createFont output", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "Inter",
              fontSize: { value: 16, unit: "px" },
              fontWeight: 400
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(
      spec,
      {
        useDefaultConfig: false,
        animations: false,
        includeTypeAugmentation: false
      },
      {
        inter: {
          name: "inter",
          title: "Inter",
          source: "local",
          family: "Inter",
          role: "sans",
          files: [
            { path: "fonts/Inter-Regular.ttf", weight: 400, style: "normal" },
            { path: "fonts/Inter-Italic.ttf", weight: 400, style: "italic" }
          ]
        }
      }
    );

    expect(content).toContain("const bodyFont = createFont({");
    expect(content).toContain("face:");
    expect(content).toContain(
      '400: { normal: "Inter-Regular", italic: "Inter-Italic" }'
    );
    expect(content).toContain("true: 16");
    expect(content).toContain('true: "400"');
  });

  it("emits only the local faces used by each typography font's weight", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "Inter",
              fontSize: { value: 16, unit: "px" },
              fontWeight: 400
            }
          },
          heading: {
            $value: {
              fontFamily: "Inter",
              fontSize: { value: 24, unit: "px" },
              fontWeight: 600
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(
      spec,
      {},
      {
        inter: {
          name: "inter",
          title: "Inter",
          source: "local",
          family: "Inter",
          role: "sans",
          files: [
            { path: "fonts/Inter-Light.ttf", weight: 300, style: "normal" },
            { path: "fonts/Inter-Regular.ttf", weight: 400, style: "normal" },
            { path: "fonts/Inter-Italic.ttf", weight: 400, style: "italic" },
            { path: "fonts/Inter-Semibold.ttf", weight: 600, style: "normal" }
          ]
        }
      }
    );
    const body = content
      .split("const bodyFont = createFont({")[1]
      ?.split("});")[0];
    const heading = content
      .split("const headingFont = createFont({")[1]
      ?.split("});")[0];

    expect(body).toContain(
      '400: { normal: "Inter-Regular", italic: "Inter-Italic" }'
    );
    expect(body).not.toContain("300: {");
    expect(body).not.toContain("600: {");
    expect(heading).toContain('600: { normal: "Inter-Semibold" }');
    expect(heading).not.toContain("300: {");
    expect(heading).not.toContain("400: {");
  });

  it("emits every local font weight when typography omits fontWeight", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "Inter",
              fontSize: { value: 16, unit: "px" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(
      spec,
      {},
      {
        inter: {
          name: "inter",
          title: "Inter",
          source: "local",
          family: "Inter",
          role: "sans",
          files: [
            { path: "fonts/Inter-Light.ttf", weight: 300, style: "normal" },
            { path: "fonts/Inter-Regular.ttf", weight: 400, style: "normal" },
            { path: "fonts/Inter-Italic.ttf", weight: 400, style: "italic" },
            { path: "fonts/Inter-Semibold.ttf", weight: 600, style: "normal" }
          ]
        }
      }
    );
    const body = createFontBlock(content, "bodyFont");

    expect(body).toContain('300: "300"');
    expect(body).toContain('400: "400"');
    expect(body).toContain('600: "600"');
  });

  it("maps font-weight token properties to the closest available local font weight", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        "font-weight": {
          $type: "fontWeight",
          thin: { $value: 100 },
          extralight: { $value: 200 },
          light: { $value: 300 },
          regular: { $value: 400 },
          medium: { $value: 500 },
          semibold: { $value: 600 },
          bold: { $value: 700 },
          extrabold: { $value: 800 },
          black: { $value: 900 }
        },
        typography: {
          $type: "typography",
          body: {
            $value: {
              fontFamily: "Inter",
              fontSize: { value: 16, unit: "px" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(
      spec,
      {},
      {
        inter: {
          name: "inter",
          title: "Inter",
          source: "local",
          family: "Inter",
          role: "sans",
          files: [
            { path: "fonts/Inter-Thin.ttf", weight: 100, style: "normal" },
            {
              path: "fonts/Inter-ExtraLight.ttf",
              weight: 200,
              style: "normal"
            },
            { path: "fonts/Inter-Light.ttf", weight: 300, style: "normal" },
            { path: "fonts/Inter-Regular.ttf", weight: 400, style: "normal" },
            { path: "fonts/Inter-Semibold.ttf", weight: 600, style: "normal" },
            { path: "fonts/Inter-Bold.ttf", weight: 700, style: "normal" }
          ]
        }
      }
    );
    const body = createFontBlock(content, "bodyFont");
    const weight = body.match(/weight: \{(?<scale>[\s\S]*?)\n  \}/)?.groups
      ?.scale;

    expect(weight).toContain('thin: "100"');
    expect(weight).toContain('extralight: "200"');
    expect(weight).toContain('light: "300"');
    expect(weight).toContain('regular: "400"');
    expect(weight).toContain('medium: "400"');
    expect(weight).toContain('semibold: "600"');
    expect(weight).toContain('bold: "700"');
    expect(weight).toContain('extrabold: "700"');
    expect(weight).toContain('black: "700"');
    expect(weight).not.toContain('300: "300"');
  });

  it("maps font-weight token properties to the closest declared Google font weight", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        "font-weight": {
          $type: "fontWeight",
          regular: { $value: 400 },
          medium: { $value: 500 },
          bold: { $value: 700 },
          black: { $value: 900 }
        },
        typography: {
          $type: "typography",
          code: {
            $value: {
              fontFamily: "Google Sans Code",
              fontSize: { value: 16, unit: "px" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(
      spec,
      {},
      {
        googleSansCode: {
          name: "google-sans-code",
          title: "Google Sans Code",
          source: "google",
          family: "Google Sans Code",
          role: "code",
          weights: [400, 700]
        }
      }
    );
    const code = createFontBlock(content, "codeFont");
    const weight = code.match(/weight: \{(?<scale>[\s\S]*?)\n  \}/)?.groups
      ?.scale;

    expect(weight).toContain('regular: "400"');
    expect(weight).toContain('medium: "400"');
    expect(weight).toContain('bold: "700"');
    expect(weight).toContain('black: "700"');
  });

  it("emits light and dark createThemes extras from scheme token sets", () => {
    function stepped(
      name: string,
      channel: (step: number) => string
    ): Record<string, { $value: string }> {
      return Object.fromEntries(
        Array.from({ length: 12 }, (_, index) => {
          const step = index + 1;
          return [`${name}${step}`, { $value: channel(step) }];
        })
      );
    }

    const themedSpec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        base: {
          spacing: {
            $type: "dimension",
            sm: { $value: { value: 8, unit: "px" } }
          }
        },
        light: {
          color: {
            $type: "color",
            primary: { $value: "#0066cc" },
            ...stepped(
              "blue",
              step => `#cce0${(step * 10).toString(16).padStart(2, "0")}`
            ),
            ...stepped(
              "gray",
              step =>
                `#f${step.toString(16)}f${step.toString(16)}f${step.toString(16)}`
            )
          }
        },
        dark: {
          color: {
            $type: "color",
            primary: { $value: "#66b3ff" },
            ...stepped(
              "blue",
              step => `#003d${(step * 10).toString(16).padStart(2, "0")}`
            ),
            ...stepped(
              "gray",
              step =>
                `#1${step.toString(16)}1${step.toString(16)}1${step.toString(16)}`
            )
          }
        },
        lightDimmed: {
          color: {
            $type: "color",
            primary: { $value: "#99c2e6" }
          }
        }
      }
    } as Schema;

    const documents = generateTamaguiConfig(themedSpec, {
      outputPath: "tamagui.config.ts",
      animations: false,
      useDefaultConfig: false
    });

    expect(Object.keys(documents).sort()).toEqual([
      "INSTALL.md",
      "tamagui.config.ts"
    ]);
    expect(documents["tamagui.config.ts"]?.meta?.data?.appendTheme).toBe(false);

    const content = documents["tamagui.config.ts"]?.chunks?.[0]?.content ?? "";
    expect(content).toContain("const themes = createThemes(");
    expect(content).toContain("extra:");
    expect(content).not.toContain("createV5Theme");
    expect(content).not.toContain("lightPalette:");
    expect(content).not.toContain("childrenThemes:");
    expect(content).not.toContain("getTheme:");
    expect(content).not.toContain("createTheme(");
    expect(content).toContain('primary: "#0066cc"');
    expect(content).toContain('primary: "#66b3ff"');
    expect(content).not.toContain("#99c2e6");
    expect(content).toContain("sm: 8");

    const install = documents["INSTALL.md"]?.chunks?.[0]?.content ?? "";
    expect(install).toContain("light, dark, and nested semantic themes");
    expect(install).toContain('defaultTheme="light"');
    expect(install).toContain('boxShadow="$ringAccent"');
  });

  it("keeps primitive palettes on createTokens and out of theme extras", () => {
    function nestedScale(
      hex: (step: number) => string,
      steps = 9
    ): Record<string, unknown> {
      const scale: Record<string, unknown> = { primitive: true };
      for (let step = 1; step <= steps; step++) {
        scale[String(step)] = { $value: hex(step) };
      }
      return scale;
    }

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            brand: {
              1: { $value: "#00ccaa" },
              2: { $value: "#006655" }
            },
            red: nestedScale(
              step => `#ff${(step * 10).toString(16).padStart(2, "0")}00`
            ),
            base: nestedScale(step => `#f${step}f${step}f${step}`)
          }
        },
        dark: {
          color: {
            $type: "color",
            red: nestedScale(
              step => `#aa${(step * 10).toString(16).padStart(2, "0")}00`
            ),
            base: nestedScale(step => `#1${step}1${step}1${step}`)
          }
        }
      }
    } as Schema;

    const flat = flattenTokens(spec.tokens);
    expect(flat.find(token => token.path === "color.red.1")?.primitive).toBe(
      true
    );
    expect(flat.find(token => token.path === "color.base.9")?.primitive).toBe(
      true
    );
    expect(
      flat.find(token => token.path === "color.brand.1")?.primitive
    ).toBeUndefined();
    expect(isPaletteGroup({ palette: true, 1: { $value: "#fff" } })).toBe(true);

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).not.toContain("childrenThemes:");
    expect(content).not.toContain("lightPalette:");
    expect(content).toContain("lightRed1:");
    expect(content).toContain("darkBase9:");
    expect(content).toContain('"#f1f1f1"');
    expect(content).toContain('"#191919"');
    const light = createThemeBlock(content, "light");
    expect(light).toContain("brand1:");
    expect(light).not.toContain("red1:");
    expect(content).not.toContain("const light_red");
  });

  it("shares identical light and dark primitive palette entries", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            blue: {
              primitive: true,
              1: { $value: "#cce0ff" },
              2: { $value: "#99c2ff" }
            }
          }
        },
        dark: {
          color: {
            $type: "color",
            blue: {
              primitive: true,
              1: { $value: "#cce0ff" },
              2: { $value: "#003d7a" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });
    const tokensBlock = tokensSource(content);

    expect(tokensBlock).toContain('blue1: "#cce0ff"');
    expect(tokensBlock).not.toContain("lightBlue1:");
    expect(tokensBlock).not.toContain("darkBlue1:");
    expect(tokensBlock).toContain('lightBlue2: "#99c2ff"');
    expect(tokensBlock).toContain('darkBlue2: "#003d7a"');
  });

  it("orders createThemes palettes background to foreground", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            base: {
              primitive: true,
              1: { $value: "#ffffff" },
              2: { $value: "#808080" },
              3: { $value: "#000000" }
            },
            background: { $value: "{color.base.1}" }
          }
        },
        dark: {
          color: {
            $type: "color",
            base: {
              primitive: true,
              1: { $value: "#f5f5f5" },
              2: { $value: "#555555" },
              3: { $value: "#111111" }
            },
            background: { $value: "{color.base.3}" }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const base = objectProperty(content, "base");
    const paletteStart = base.indexOf("palette:");
    const palette = base.slice(paletteStart);
    const lightStart = palette.indexOf("light: [");
    const darkStart = palette.indexOf("dark: [");
    const lightPalette = palette.slice(lightStart, darkStart);
    const darkPalette = palette.slice(
      darkStart,
      palette.indexOf("}", darkStart)
    );

    expect(lightPalette.indexOf("lightBase1.val")).toBeLessThan(
      lightPalette.indexOf("lightBase3.val")
    );
    expect(darkPalette.indexOf("darkBase3.val")).toBeLessThan(
      darkPalette.indexOf("darkBase1.val")
    );
  });

  it("maps token theme properties onto createThemes children", () => {
    function nestedScale(
      hex: (step: number) => string,
      steps = 9
    ): Record<string, unknown> {
      const scale: Record<string, unknown> = { primitive: true };
      for (let step = 1; step <= steps; step++) {
        scale[String(step)] = { $value: hex(step) };
      }
      return scale;
    }

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            base: nestedScale(step => `#f${step}f${step}f${step}`),
            red: nestedScale(
              step => `#ff${(step * 10).toString(16).padStart(2, "0")}00`
            ),
            yellow: nestedScale(
              step => `#ffff${(step * 10).toString(16).padStart(2, "0")}`
            ),
            green: nestedScale(
              step => `#00ff${(step * 10).toString(16).padStart(2, "0")}`
            ),
            sky: nestedScale(
              step => `#00${(step * 10).toString(16).padStart(2, "0")}ff`
            ),
            purple: nestedScale(
              step => `#${(step * 10).toString(16).padStart(2, "0")}00ff`
            ),
            brand: {
              1: { $value: "#00ccaa" },
              2: { $value: "#006655" }
            },
            foreground: {
              danger: { $value: "{color.red.7}", theme: "danger" },
              warning: { $value: "{color.yellow.4}", theme: "warning" },
              success: { $value: "{color.green.6}", theme: "success" },
              info: { $value: "{color.sky.3}", theme: "info" },
              discovery: { $value: "{color.purple.7}", theme: "discovery" },
              accent: { $value: "{color.brand.1}", theme: "accent" },
              positive: { $value: "{color.green.4}", theme: "positive" },
              "on-danger": { $value: "{color.base.1}", theme: "danger" },
              "on-success": { $value: "{color.base.1}", theme: "success" }
            },
            background: {
              success: { $value: "{color.green.6}", theme: "success" },
              "success-subtle": { $value: "{color.green.9}", theme: "success" },
              "primary-subtle": {
                $value: "{color.base.2}",
                theme: "primary"
              }
            }
          }
        },
        dark: {
          color: {
            $type: "color",
            base: nestedScale(step => `#1${step}1${step}1${step}`),
            red: nestedScale(
              step => `#aa${(step * 10).toString(16).padStart(2, "0")}00`
            ),
            yellow: nestedScale(
              step => `#aaaa${(step * 10).toString(16).padStart(2, "0")}`
            ),
            green: nestedScale(
              step => `#00aa${(step * 10).toString(16).padStart(2, "0")}`
            ),
            sky: nestedScale(
              step => `#00${(step * 10).toString(16).padStart(2, "0")}aa`
            ),
            purple: nestedScale(
              step => `#${(step * 10).toString(16).padStart(2, "0")}00aa`
            ),
            brand: {
              1: { $value: "#00aa88" },
              2: { $value: "#003322" }
            },
            foreground: {
              danger: { $value: "{color.red.7}", theme: "danger" },
              warning: { $value: "{color.yellow.4}", theme: "warning" },
              success: { $value: "{color.green.6}", theme: "success" },
              info: { $value: "{color.sky.3}", theme: "info" },
              discovery: { $value: "{color.purple.7}", theme: "discovery" },
              accent: { $value: "{color.brand.1}", theme: "accent" },
              positive: { $value: "{color.green.4}", theme: "positive" },
              "on-danger": { $value: "{color.base.1}", theme: "danger" },
              "on-success": { $value: "{color.base.1}", theme: "success" }
            },
            background: {
              success: { $value: "{color.green.6}", theme: "success" },
              "success-subtle": { $value: "{color.green.9}", theme: "success" },
              "primary-subtle": {
                $value: "{color.base.2}",
                theme: "primary"
              }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).toContain("createThemes");
    expect(content).toContain("childrenThemes:");
    expect(content).toContain("getTheme:");
    expect(content).toContain("danger: {}");
    expect(content).toContain("warning: {}");
    expect(content).toContain("success: {}");
    expect(content).toContain("accent:");
    expect(content).toContain("primary: {}");
    expect(content).toContain("const childThemeExtras");

    const danger = createThemeBlock(content, "light_danger");
    expect(danger).toContain("foreground:");
    expect(danger).toContain("foregroundOn:");
    expect(danger).not.toContain("foregroundDanger");

    const success = createThemeBlock(content, "light_success");
    expect(success).toContain("background:");
    expect(success).toContain("backgroundSubtle:");
    expect(success).toContain("foreground:");
    expect(success).toContain("foregroundOn:");

    const primary = createThemeBlock(content, "light_primary");
    expect(primary).toContain("backgroundSubtle:");
    expect(primary).not.toContain("backgroundPrimarySubtle");

    expect(content).toContain("tokens.color.lightRed7.val");
    expect(content).toContain("tokens.color.darkRed7.val");
    expect(content).toContain('"#00ccaa"');
    expect(content).toContain('"#00aa88"');
    expect(content).toContain("childrenThemes:");
    expect(content).toContain("getTheme:");
    expect(content).not.toContain("const light_red");

    const v3 = renderConfig(spec, {
      target: "v3",
      animations: false,
      includeTypeAugmentation: false
    });
    expect(v3).not.toContain("@tamagui/theme-builder");
    expect(v3).not.toContain("createThemes(");
    expect(objectProperty(v3, "light_danger")).toContain("foreground:");
    expect(objectProperty(v3, "dark_danger")).toContain("foreground:");
    expect(objectProperty(v3, "light_success")).toContain(
      '"background-subtle":'
    );
    expect(objectProperty(v3, "light_success")).toContain('"foreground-on":');
    expect(objectProperty(v3, "light_success")).not.toContain(
      "backgroundSubtle:"
    );
    expect(objectProperty(v3, "light_accent")).toContain("foreground:");
    expect(objectProperty(v3, "light")).not.toContain("backgroundHover:");
  });

  it("keeps only token-owned values in frozen v3 themes", () => {
    const schema = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            surface: { $value: "#f0f0f0" },
            foreground: {
              accent: { $value: "#008080", theme: "accent" }
            }
          }
        },
        dark: {
          color: {
            $type: "color",
            surface: { $value: "#101010" },
            foreground: {
              accent: { $value: "#80ffff", theme: "accent" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(schema, { target: "v3", animations: false });
    const start = content.indexOf("const themes = ") + "const themes = ".length;
    const themes = JSON.parse(
      content.slice(start, content.indexOf("\n};", start) + 2)
    );

    expect(Object.keys(themes.light)).toEqual(["surface"]);
    expect(Object.keys(themes.dark)).toEqual(["surface"]);
    expect(Object.keys(themes.light_accent)).toEqual(["foreground"]);
    expect(Object.keys(themes.dark_accent)).toEqual(["foreground"]);
  });

  it("sorts frozen v3 theme color properties alphabetically", () => {
    const schema = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            foreground: { $value: "#111111" },
            background: { $value: "#ffffff" },
            accent: { $value: "#0066cc" },
            "background-hovered": { $value: "#f0f0f0" }
          }
        }
      }
    } as Schema;

    const v2 = renderConfig(schema, { animations: false });
    expect(createThemeBlock(v2, "light")).toContain("backgroundHovered:");
    expect(v2).toContain("backgroundHovered: string;");

    const content = renderConfig(schema, { target: "v3", animations: false });
    const start = content.indexOf("const themes = ") + "const themes = ".length;
    const themes = JSON.parse(
      content.slice(start, content.indexOf("\n};", start) + 2)
    );

    expect(Object.keys(themes.light)).toEqual([
      "accent",
      "background",
      "background-hovered",
      "foreground"
    ]);
    expect(content).toContain('"background-hovered": string;');
    expect(content).not.toContain("backgroundHovered");
  });

  it("prefers OKLCH for generated color tokens and frozen theme values", () => {
    const schema = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            red: { primitive: true, 1: { $value: "#ff0000" } },
            surface: { $value: "{color.red.1}" },
            overlay: { $value: "#ff000080" },
            known: { $value: "oklch(0.5 0.1 200)" }
          }
        }
      }
    } as Schema;

    const content = renderConfig(schema, { target: "v3", animations: false });
    expect(content).toContain('lightRed1: "oklch(0.627955 0.257683 29.234)"');
    const light = objectProperty(content, "light");
    expect(light).toContain("surface: tokens.color.lightRed1");
    expect(light).toMatch(/overlay: "oklch\(.+ \/ 0\.502\)"/);
    expect(light).toContain('known: "oklch(0.5 0.1 200)"');
  });

  it("strips the theme name from semantic keys on the named theme", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            foreground: {
              primary: { $value: "#111111", theme: "primary" },
              secondary: { $value: "#444444", theme: "secondary" },
              tertiary: { $value: "#777777", theme: "tertiary" },
              "on-primary": { $value: "#fafafa", theme: "primary" }
            },
            background: {
              primary: { $value: "#ffffff", theme: "primary" },
              "primary-subtle": { $value: "#f5f5f5", theme: "primary" },
              secondary: { $value: "#eeeeee", theme: "secondary" },
              page: { $value: "#fafafa" }
            },
            border: {
              primary: { $value: "#cccccc", theme: "primary" },
              secondary: { $value: "#bbbbbb", theme: "secondary" }
            }
          }
        },
        dark: {
          color: {
            $type: "color",
            foreground: {
              primary: { $value: "#f5f5f5", theme: "primary" },
              secondary: { $value: "#aaaaaa", theme: "secondary" },
              tertiary: { $value: "#888888", theme: "tertiary" },
              "on-primary": { $value: "#0a0a0a", theme: "primary" }
            },
            background: {
              primary: { $value: "#111111", theme: "primary" },
              "primary-subtle": { $value: "#1a1a1a", theme: "primary" },
              secondary: { $value: "#222222", theme: "secondary" },
              page: { $value: "#0a0a0a" }
            },
            border: {
              primary: { $value: "#444444", theme: "primary" },
              secondary: { $value: "#555555", theme: "secondary" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const light = createThemeBlock(content, "light");
    expect(light).toContain("backgroundPage:");
    expect(light).not.toContain("backgroundPrimary:");
    expect(light).not.toContain("foregroundPrimary:");

    const lightPrimary = createThemeBlock(content, "light_primary");
    expect(lightPrimary).toMatch(/^\s*foreground:/m);
    expect(lightPrimary).toMatch(/^\s*foregroundOn:/m);
    expect(lightPrimary).toMatch(/^\s*background:/m);
    expect(lightPrimary).toMatch(/^\s*backgroundSubtle:/m);
    expect(lightPrimary).toMatch(/^\s*border:/m);
    expect(lightPrimary).not.toMatch(/^\s*backgroundPrimary/m);
    expect(lightPrimary).not.toMatch(/^\s*foregroundPrimary/m);

    const lightSecondary = createThemeBlock(content, "light_secondary");
    expect(lightSecondary).toContain("foreground:");
    expect(lightSecondary).toContain("background:");
    expect(lightSecondary).toContain("border:");

    const darkPrimary = createThemeBlock(content, "dark_primary");
    expect(darkPrimary).toContain("background:");
    expect(darkPrimary).toContain("backgroundSubtle:");
    expect(content).toContain("primary: {}");
    expect(content).toContain("tertiary: {}");
  });

  it("puts untagged semantic colors on the light and dark base themes", () => {
    function nestedScale(
      hex: (step: number) => string,
      steps = 6
    ): Record<string, unknown> {
      const scale: Record<string, unknown> = { primitive: true };
      for (let step = 1; step <= steps; step++) {
        scale[String(step)] = { $value: hex(step) };
      }
      return scale;
    }

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            base: nestedScale(step => `#f${step}f${step}f${step}`),
            blue: nestedScale(step => `#0000f${step}`),
            yellow: nestedScale(step => `#ffff${step}${step}`),
            primary: { $value: "{color.blue.6}" },
            background: { $value: "{color.base.1}" },
            accent: { $value: "#00ccaa" },
            foreground: {
              warning: { $value: "{color.yellow.4}", theme: "warning" }
            }
          }
        },
        dark: {
          color: {
            $type: "color",
            base: nestedScale(step => `#1${step}1${step}1${step}`),
            blue: nestedScale(step => `#0000a${step}`),
            yellow: nestedScale(step => `#aaaa${step}${step}`),
            primary: { $value: "{color.blue.6}" },
            background: { $value: "{color.base.1}" },
            accent: { $value: "#00aa88" },
            foreground: {
              warning: { $value: "{color.yellow.4}", theme: "warning" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const light = createThemeBlock(content, "light");
    expect(light).toContain("background: tokens.color.lightBase1.val");
    expect(light).toContain("primary: tokens.color.lightBlue6.val");
    expect(light).toContain('accent: "#00ccaa"');
    expect(light).not.toContain("foregroundWarning");

    const dark = createThemeBlock(content, "dark");
    expect(dark).toContain("background: tokens.color.darkBase1.val");
    expect(dark).toContain("primary: tokens.color.darkBlue6.val");
    expect(dark).toContain('accent: "#00aa88"');

    const warning = createThemeBlock(content, "light_warning");
    expect(warning).toContain("foreground:");
    expect(warning).not.toContain("foregroundWarning");
    expect(content).not.toContain("var(--");
    expect(content).not.toContain("{color.");
    expect(content).toContain("export interface AppTheme {");
    expect(content).toContain("primary: string;");
    expect(content).toContain("background: string;");
    expect(content).toContain("accent: string;");
    expect(content).toContain("foreground: string;");
  });

  it("keeps semantic colors (including computed hex states) off createTokens", () => {
    function nestedScale(
      hex: (step: number) => string,
      steps = 9
    ): Record<string, unknown> {
      const scale: Record<string, unknown> = { primitive: true };
      for (let step = 1; step <= steps; step++) {
        scale[String(step)] = { $value: hex(step) };
      }
      return scale;
    }

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            red: nestedScale(
              step => `#ff${(step * 10).toString(16).padStart(2, "0")}00`
            ),
            background: {
              danger: { $value: "{color.red.7}", theme: "danger" },
              "danger-hover": { $value: "#a12e37", theme: "danger" },
              "danger-pressed": { $value: "#8b272f", theme: "danger" },
              "danger-disabled": { $value: "#c96b72", theme: "danger" }
            },
            overlay: {
              "background-hover": { $value: "#1a1a1acc" }
            },
            foreground: {
              "link-hover": { $value: "#2563eb" }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const tokensBlock = tokensSource(content);
    expect(tokensBlock).toContain("lightRed7:");
    expect(tokensBlock).not.toContain("backgroundDangerHover");
    expect(tokensBlock).not.toContain("backgroundDangerPressed");
    expect(tokensBlock).not.toContain("backgroundDangerDisabled");
    expect(tokensBlock).not.toContain("backgroundDanger:");
    expect(tokensBlock).not.toContain("overlayBackgroundHover");
    expect(tokensBlock).not.toContain("foregroundLinkHover");

    const danger = createThemeBlock(content, "light_danger");
    expect(danger).toContain("background: tokens.color.lightRed7.val");
    expect(danger).toContain('backgroundHover: "#a12e37"');
    expect(danger).toContain('backgroundPressed: "#8b272f"');
    expect(danger).toContain('backgroundDisabled: "#c96b72"');
    expect(danger).not.toContain("backgroundDangerHover");
    expect(danger).not.toContain("tokens.color.backgroundDangerHover");

    const light = createThemeBlock(content, "light");
    expect(light).toContain('overlayBackgroundHover: "#1a1a1acc"');
    expect(light).toContain('foregroundLinkHover: "#2563eb"');
  });

  it("references an existing color token when a theme color only matches its value", () => {
    const schema = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        color: {
          $type: "color",
          green: {
            primitive: true,
            2: { $value: "#22aa44" }
          },
          outline: { $value: "#22aa44" },
          separate: { $value: "#123456" }
        }
      }
    } as Schema;

    const v2 = renderConfig(schema, { animations: false });
    expect(createThemeBlock(v2, "light")).toContain(
      "outline: tokens.color.green2.val"
    );
    expect(createThemeBlock(v2, "light")).toContain('separate: "#123456"');

    const v3 = renderConfig(schema, { target: "v3", animations: false });
    expect(v3).toContain("outline: tokens.color.green2");
    expect(v3).toContain('green2: "oklch(');
  });

  it("emits AppTheme from semantic createThemes keys", () => {
    const content = renderConfig(spec, {
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).not.toContain("interface V5Theme");
    expect(content).toContain("export interface AppTheme {");
    expect(content).toContain("backgroundAccent: string;");
    expect(content).toContain("blue1: string;");
    expect(content).not.toContain("gray1: string;");
  });

  it("emits CSS color strings and box-shadow strings in createTokens", () => {
    const insetLayer = {
      color: {
        colorSpace: "srgb",
        components: [0, 0, 0],
        alpha: 0.05,
        hex: "#000000"
      },
      offsetX: { value: 0, unit: "px" },
      offsetY: { value: 1, unit: "px" },
      blur: { value: 1, unit: "px" },
      spread: { value: 0, unit: "px" },
      inset: true
    };

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            brand: {
              primitive: true,
              1: { $value: "#00ccaa" },
              2: { $value: "#006655" }
            },
            primary: {
              $value: {
                colorSpace: "srgb",
                components: [0, 0.4, 0.8],
                hex: "#0066cc"
              }
            },
            foreground: {
              accent: { $value: "{color.brand.1}" }
            }
          },
          "inset-shadow": {
            xs: { $type: "shadow", $value: insetLayer }
          },
          shadow: {
            sm: {
              $type: "shadow",
              $value: {
                ...insetLayer,
                inset: false,
                offsetY: { value: 2, unit: "px" }
              }
            }
          }
        },
        dark: {
          color: {
            $type: "color",
            brand: {
              primitive: true,
              1: { $value: "#00aa88" },
              2: { $value: "#003322" }
            },
            foreground: {
              accent: { $value: "{color.brand.1}" }
            }
          }
        }
      }
    } as Schema;

    const flat = flattenTokens(spec.tokens);
    expect(flat.find(token => token.path === "inset-shadow.xs")?.category).toBe(
      "insetShadow"
    );
    expect(flat.find(token => token.path === "inset-shadow.xs")?.tokenKey).toBe(
      "xs"
    );
    expect(
      flat.find(token => token.path === "inset-shadow.xs")?.tamaguiValue
    ).toBe("inset 0px 1px 1px 0px #0000000d");

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const tokensBlock = tokensSource(content);
    expect(tokensBlock).toContain("color: {");
    expect(tokensBlock).toContain('lightBrand1: "#00ccaa"');
    expect(tokensBlock).toContain('darkBrand1: "#00aa88"');
    expect(tokensBlock).not.toContain("primary:");
    expect(content).toContain('primary: "#0066cc"');
    expect(content).not.toContain("colorSpace");
    expect(content).toContain("shadow: {");
    expect(content).toContain("insetShadow: {");
    expect(content).toContain("xs:");
    expect(content).toContain("inset 0px 1px 1px 0px #0000000d");
    expect(content).not.toContain("insetShadowXs:");
    expect(content).not.toContain("[object Object]");
    expect(content).not.toMatch(/space:\s*\{[^}]*insetShadow/s);
  });

  it("resolves ring shadow color aliases to color constants", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            brand: {
              primitive: true,
              1: { $value: "#00ccaa" }
            },
            border: {
              accent: { $value: "{color.brand.1}" }
            }
          },
          ring: {
            accent: {
              $type: "shadow",
              $value: {
                color: "{color.border.accent}",
                offsetX: { value: 0, unit: "px" },
                offsetY: { value: 0, unit: "px" },
                blur: { value: 0, unit: "px" },
                spread: { value: 3, unit: "px" }
              }
            },
            "accent-subtle": {
              $type: "shadow",
              $value: {
                color: "{color.border.accent}",
                offsetX: { value: 0, unit: "px" },
                offsetY: { value: 0, unit: "px" },
                blur: { value: 0, unit: "px" },
                spread: { value: 1, unit: "px" }
              }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const tokensBlock = tokensSource(content);
    const light = createThemeBlock(content, "light");

    expect(tokensBlock).not.toContain("ringAccent");
    expect(light).toContain('ringAccent: "0px 0px 0px 3px #00ccaa"');
    expect(light).toContain('ringAccentSubtle: "0px 0px 0px 1px #00ccaa"');
    expect(content).not.toContain("var(--color-border-accent)");
    expect(content).not.toContain("{color.border.accent}");
  });

  it("emits ring shadows on light and dark createThemes extras", () => {
    function nestedScale(
      hex: (step: number) => string,
      steps = 9
    ): Record<string, unknown> {
      const scale: Record<string, unknown> = { primitive: true };
      for (let step = 1; step <= steps; step++) {
        scale[String(step)] = { $value: hex(step) };
      }
      return scale;
    }

    const ringLayer = (color: string, spread: number) => ({
      $type: "shadow",
      $value: {
        color,
        offsetX: { value: 0, unit: "px" },
        offsetY: { value: 0, unit: "px" },
        blur: { value: 0, unit: "px" },
        spread: { value: spread, unit: "px" }
      }
    });

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            base: nestedScale(step => `#f${step}f${step}f${step}`),
            brand: {
              primitive: true,
              1: { $value: "#00ccaa" }
            },
            border: {
              primary: { $value: "{color.base.7}" },
              accent: { $value: "{color.brand.1}" }
            }
          },
          ring: {
            primary: ringLayer("{color.border.primary}", 3),
            accent: ringLayer("{color.border.accent}", 3)
          }
        },
        dark: {
          color: {
            $type: "color",
            base: nestedScale(step => `#1${step}1${step}1${step}`),
            brand: {
              primitive: true,
              1: { $value: "#00aa88" }
            },
            border: {
              primary: { $value: "{color.base.7}" },
              accent: { $value: "{color.brand.1}" }
            }
          },
          ring: {
            primary: ringLayer("{color.border.primary}", 3),
            accent: ringLayer("{color.border.accent}", 3)
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const tokensBlock = tokensSource(content);
    const light = createThemeBlock(content, "light");
    const dark = createThemeBlock(content, "dark");

    expect(tokensBlock).not.toContain("ringPrimary");
    expect(tokensBlock).not.toContain("ringAccent");
    expect(light).toContain('ringPrimary: "0px 0px 0px 3px #f7f7f7"');
    expect(light).toContain('ringAccent: "0px 0px 0px 3px #00ccaa"');
    expect(dark).toContain('ringPrimary: "0px 0px 0px 3px #171717"');
    expect(dark).toContain('ringAccent: "0px 0px 0px 3px #00aa88"');
    expect(content).toContain("ringAccent: string;");
    expect(content).toContain("ringPrimary: string;");
    expect(content).not.toContain("var(--");
    expect(content).not.toContain("{color.");
  });

  it("maps themed shadow tokens onto nested createThemes children", () => {
    const ringLayer = (color: string, spread: number) => ({
      $type: "shadow" as const,
      $value: {
        color,
        offsetX: { value: 0, unit: "px" },
        offsetY: { value: 0, unit: "px" },
        blur: { value: 0, unit: "px" },
        spread: { value: spread, unit: "px" }
      }
    });

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        light: {
          color: {
            $type: "color",
            brand: { primitive: true, 1: { $value: "#00ccaa" } },
            background: {
              primary: { $value: "#ffffff", theme: "primary" }
            }
          },
          ring: {
            primary: { ...ringLayer("#111111", 3), theme: "primary" },
            "primary-subtle": { ...ringLayer("#222222", 1), theme: "primary" },
            accent: { ...ringLayer("{color.brand.1}", 3), theme: "accent" }
          },
          shadow: {
            primary: {
              $type: "shadow",
              theme: "primary",
              $value: {
                color: "#00000026",
                offsetX: { value: 0, unit: "px" },
                offsetY: { value: 1, unit: "px" },
                blur: { value: 2, unit: "px" },
                spread: { value: 0, unit: "px" }
              }
            },
            "accent-subtle": {
              $type: "shadow",
              theme: "accent",
              $value: {
                color: "#00ccaa33",
                offsetX: { value: 0, unit: "px" },
                offsetY: { value: 4, unit: "px" },
                blur: { value: 8, unit: "px" },
                spread: { value: 0, unit: "px" }
              }
            }
          }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const light = createThemeBlock(content, "light");
    expect(light).not.toMatch(/^\s*ringPrimary:/m);
    expect(light).not.toMatch(/^\s*ringAccent:/m);

    const primary = createThemeBlock(content, "light_primary");
    expect(primary).toMatch(/^\s*background:/m);
    expect(primary).toMatch(/^\s*ring:/m);
    expect(primary).toMatch(/^\s*ringSubtle:/m);
    expect(primary).toMatch(/^\s*shadow:/m);
    expect(primary).toContain('ring: "0px 0px 0px 3px #111111"');
    expect(primary).toContain('ringSubtle: "0px 0px 0px 1px #222222"');
    expect(primary).toContain('shadow: "0px 1px 2px 0px #00000026"');
    expect(primary).not.toMatch(/^\s*ringPrimary:/m);
    expect(primary).not.toMatch(/^\s*shadowPrimary:/m);

    const accent = createThemeBlock(content, "light_accent");
    expect(accent).toMatch(/^\s*ring:/m);
    expect(accent).toMatch(/^\s*shadowSubtle:/m);
    expect(accent).toContain('ring: "0px 0px 0px 3px #00ccaa"');
    expect(accent).toContain('shadowSubtle: "0px 4px 8px 0px #00ccaa33"');
  });

  it("emits fontSize, dropShadow, and textShadow as createTokens categories", () => {
    const shadowLayer = {
      color: {
        colorSpace: "srgb",
        components: [0, 0, 0],
        alpha: 0.15,
        hex: "#000000"
      },
      offsetX: { value: 0, unit: "px" },
      offsetY: { value: 1, unit: "px" },
      blur: { value: 2, unit: "px" },
      spread: { value: 0, unit: "px" }
    };

    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        size: {
          $type: "dimension",
          sm: { $value: { value: 8, unit: "px" } }
        },
        "font-size": {
          $type: "dimension",
          sm: { $value: { value: 0.875, unit: "rem" } },
          base: { $value: { value: 1, unit: "rem" } }
        },
        "drop-shadow": {
          sm: { $type: "shadow", $value: shadowLayer }
        },
        "text-shadow": {
          xs: { $type: "shadow", $value: shadowLayer }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    expect(content).toContain("fontSize: {");
    expect(content).toContain("sm: px(14)");
    expect(content).toContain("base: px(16)");
    expect(content).not.toContain("fontSizeSm:");
    expect(content).toMatch(/size:\s*\{[^}]*sm:\s*8/s);
    expect(content).toContain("dropShadow: {");
    expect(content).toContain("drop-shadow(0px 1px 2px #00000026)");
    expect(content).toContain("textShadow: {");
    expect(content).not.toContain("dropShadowSm:");
    expect(content).not.toContain("textShadowXs:");
  });

  it("resolves semantic border-radius aliases into createTokens radius", () => {
    const spec = {
      components: {},
      icons: {},
      fonts: {},
      tokens: {
        "border-radius": {
          $type: "dimension",
          lg: { $value: { value: 0.5, unit: "rem" } },
          md: { $value: { value: 0.375, unit: "rem" } },
          sm: { $value: { value: 0.25, unit: "rem" } },
          xs: { $value: { value: 0.125, unit: "rem" } },
          container: { $value: "{border-radius.lg}" },
          card: { $value: "{border-radius.md}" },
          trigger: { $value: "{border-radius.sm}" },
          control: { $value: "{border-radius.xs}" },
          dialog: { $value: "{border-radius.xs}" },
          popover: { $value: "{border-radius.xs}" },
          tooltip: { $value: "{border-radius.xs}" }
        }
      }
    } as Schema;

    const content = renderConfig(spec, {
      useDefaultConfig: false,
      animations: false,
      includeTypeAugmentation: false
    });

    const tokensBlock = tokensSource(content);

    expect(tokensBlock).toContain("radius: {");
    expect(tokensBlock).toContain("lg: 8");
    expect(tokensBlock).toContain("md: 6");
    expect(tokensBlock).toContain("sm: 4");
    expect(tokensBlock).toContain("xs: 2");
    expect(tokensBlock).toContain("container: 8");
    expect(tokensBlock).toContain("card: 6");
    expect(tokensBlock).toContain("trigger: 4");
    expect(tokensBlock).toContain("control: 2");
    expect(tokensBlock).toContain("dialog: 2");
    expect(tokensBlock).toContain("popover: 2");
    expect(tokensBlock).toContain("tooltip: 2");
    expect(tokensBlock).not.toContain("{border-radius");
    expect(tokensBlock).not.toContain("var(--border-radius");
  });
});

describe("tamagui screenshots", () => {
  it("captures the generated file and links the image", async () => {
    const seen: unknown[] = [];
    const { documents, assets } = await materializeScreenshots(
      await generateTamaguiConfig(
        { ...spec, tokens: { light: tokens, dark: tokens } } as Schema,
        {
          outputPath: "out/tamagui.config.ts",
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
        }
      )
    );

    expect(seen).toEqual([
      ["light", "out/tamagui.config.ts"],
      ["dark", "out/tamagui.config.ts"]
    ]);
    expect(assets.map(asset => asset.path)).toEqual([
      "out/screenshots/light/card.png",
      "out/screenshots/dark/card.png"
    ]);
    const guide = documents["out/INSTALL.md"]!.chunks!.map(
      chunk => chunk.content
    ).join("");
    for (const { path } of assets) {
      expect(guide).toContain(`(./${path.replace(/^out\//, "")})`);
    }
  });
});
