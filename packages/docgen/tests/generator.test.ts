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
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import extract from "../src/extract";
import generate, { generateDocs, resolveFontWeights } from "../src/generate";
import { flattenTokens } from "../src/lib/flatten";
import {
  escapeTableCell,
  formatTokenValue,
  toCssVar,
  toSlug
} from "../src/lib/format";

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
    }
  },
  font: {
    family: {
      sans: {
        $type: "fontFamily",
        $value: ["Inter", "system-ui", "sans-serif"]
      }
    },
    size: {
      $type: "dimension",
      sm: { $value: { value: 14, unit: "px" } },
      md: { $value: { value: 16, unit: "px" } },
      lg: { $value: { value: 20, unit: "px" } }
    }
  },
  spacing: {
    $type: "dimension",
    sm: { $value: { value: 8, unit: "px" } }
  }
} satisfies Schema["tokens"];

const spec = {
  name: "Acme Design System",
  components: {
    button: {
      name: "button",
      title: "Button",
      type: "ui",
      description: "Displays a button or a component that looks like one.",
      dependencies: { "@radix-ui/react-slot": "*" },
      files: [{ path: "registry/ui/button.tsx", type: "ui" }],
      usage: [
        {
          name: "default",
          title: "Default",
          description: "A primary button.",
          path: "usage/default.tsx",
          language: "tsx",
          content:
            "export default function Default() {\n  return <Button>Click</Button>;\n}"
        }
      ]
    },
    "login-form": {
      name: "login-form",
      title: "Login Form",
      type: "component",
      description: "A login form with email and password.",
      registryDependencies: { button: "*", input: "*" },
      files: [
        {
          path: "registry/components/login-form.tsx",
          type: "component",
          target: "components/login-form.tsx"
        }
      ]
    },
    dashboard: {
      name: "dashboard",
      title: "dashboard",
      type: "page",
      files: [{ path: "registry/pages/dashboard.tsx", type: "page" }]
    },
    hero: {
      name: "hero",
      title: "hero",
      type: "block",
      category: "marketing",
      tags: ["marketing"],
      description: "Use above the fold."
    },
    "use-mobile": {
      name: "use-mobile",
      title: "use-mobile"
    }
  },
  icons: {
    home: {
      name: "home",
      title: "Home",
      category: "navigation",
      tags: ["house", "nav"],
      description: "Navigate to the home screen.",
      files: [
        {
          path: "assets/icons/light/home.svg",
          type: "svg",
          theme: "light",
          content:
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V21H3z"/></svg>'
        },
        {
          path: "assets/icons/dark/home.svg",
          type: "svg",
          theme: "dark",
          content:
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V21H3z" fill="#fff"/></svg>'
        }
      ]
    },
    settings: {
      name: "settings",
      title: "Settings",
      files: [
        {
          path: "assets/icons/settings.svg",
          type: "svg",
          content:
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg>'
        }
      ]
    }
  },
  fonts: {},
  tokens
} satisfies Schema;

describe("format", () => {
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

  it("formats dimensions", () => {
    expect(formatTokenValue({ value: 8, unit: "px" }, "dimension")).toBe("8px");
  });

  it("builds css vars from paths", () => {
    expect(toCssVar("color.primary", "rw")).toBe("--rw-color-primary");
  });

  it("slugifies group names", () => {
    expect(toSlug("Font Size")).toBe("font-size");
  });

  it("escapes markdown table cells", () => {
    expect(escapeTableCell("a|b<c{d")).toBe("a\\|b\\<c\\{d");
  });
});

describe("flattenTokens", () => {
  it("preserves color token themes independently of token-set themes", () => {
    const flat = flattenTokens({
      light: {
        color: {
          accent: { $type: "color", $value: "#f00", theme: "danger" },
          plain: { $type: "color", $value: "#fff" }
        }
      }
    } as unknown as Schema["tokens"]);

    expect(flat.find(token => token.path === "color.accent")).toEqual(
      expect.objectContaining({ theme: "light", childTheme: "danger" })
    );
    expect(
      flat.find(token => token.path === "color.plain")?.childTheme
    ).toBeUndefined();
  });

  it("walks nested DTCG tokens", () => {
    const flat = flattenTokens(spec.tokens);
    expect(flat.map(token => token.path)).toEqual(
      expect.arrayContaining([
        "color.primary",
        "color.secondary",
        "font.family.sans",
        "font.size.sm",
        "spacing.sm"
      ])
    );
    expect(flat.find(token => token.path === "color.primary")?.cssValue).toBe(
      "#0066cc"
    );
  });

  it("omits tokens marked skipDocs", () => {
    const flat = flattenTokens({
      color: {
        visible: { $type: "color", $value: "#0066cc" },
        hidden: { $type: "color", $value: "#663399", skipDocs: true }
      }
    } as Schema["tokens"]);

    expect(flat.map(token => token.path)).toEqual(["color.visible"]);
  });
});

describe("docgen extract plugin", () => {
  it("orders shared color names consistently across swatches", () => {
    const documents = generateDocs(
      {
        ...spec,
        tokens: {
          color: {
            brand: {
              group: "brand",
              primary: { $type: "color", $value: "#00f" },
              accent: { $type: "color", $value: "#0f0" }
            },
            status: {
              group: "status",
              danger: { $type: "color", $value: "#f00" },
              accent: { $type: "color", $value: "#ff0" },
              primary: { $type: "color", $value: "#0ff" }
            }
          }
        } as unknown as Schema["tokens"]
      },
      { outputPath: "out" }
    );
    const status =
      (documents["out/tokens/color.mdx"]?.chunks?.[0]?.content ?? "").split(
        "## Status\n\n"
      )[1] ?? "";

    expect(status.indexOf("`color.status.primary`")).toBeLessThan(
      status.indexOf("`color.status.accent`")
    );
  });

  it("is a Razorwind Plugin", () => {
    const plugin = extract({});
    expect(plugin.name).toBe("docgen:extract");
    expect(typeof plugin.extract).toBe("function");
  });

  it("passes the schema through", async () => {
    const plugin = extract({});
    await expect(plugin.extract?.(spec, {} as never)).resolves.toBe(spec);
  });
});

describe("docgen generate plugin", () => {
  it("includes colors marked semantic in the semantic section", () => {
    const documents = generateDocs(
      {
        ...spec,
        tokens: {
          color: {
            base: { $type: "color", $value: "#fff" },
            surface: { $type: "color", $value: "#eee", semantic: true },
            status: {
              semantic: true,
              group: "status",
              ok: { $type: "color", $value: "#0f0" }
            }
          }
        } as unknown as Schema["tokens"]
      },
      { outputPath: "out" }
    );
    const colors =
      documents["out/tokens/color.mdx"]?.chunks?.[0]?.content ?? "";
    const [before, semantic] = colors.split("## Semantic colors\n\n");

    expect(before).toContain("`color.base`");
    expect(semantic).toContain("`color.surface`");
    expect(semantic?.split("### Status\n\n")[1]).toContain("`color.status.ok`");
    expect(colors.match(/`color.surface`/g)).toHaveLength(1);
  });

  it("groups color tokens by their own themes and retains unthemed colors", () => {
    const documents = generateDocs(
      {
        ...spec,
        tokens: {
          color: {
            base: { $type: "color", $value: "#fff" },
            danger: { $type: "color", $value: "#f00", theme: "danger" },
            warning: { $type: "color", $value: "#ff0", theme: "warning" }
          }
        } as unknown as Schema["tokens"]
      },
      { outputPath: "out" }
    );
    const colors =
      documents["out/tokens/color.mdx"]?.chunks?.[0]?.content ?? "";

    expect(colors.split("## Danger\n\n")[1]?.split("## Warning")[0]).toContain(
      "`color.danger`"
    );
    expect(colors.split("## Warning\n\n")[1]).toContain("`color.warning`");
    expect(colors.match(/`color.base`/g)).toHaveLength(1);
    expect(colors.match(/`color.danger`/g)).toHaveLength(1);
    expect(colors.match(/`color.warning`/g)).toHaveLength(1);
  });

  it("groups color tokens by their own groups", () => {
    const documents = generateDocs(
      {
        ...spec,
        tokens: {
          color: {
            base: { $type: "color", $value: "#fff" },
            brand: {
              group: "brand",
              primary: { $type: "color", $value: "#00f" }
            }
          }
        } as unknown as Schema["tokens"]
      },
      { outputPath: "out" }
    );
    const colors =
      documents["out/tokens/color.mdx"]?.chunks?.[0]?.content ?? "";

    expect(colors.split("## Brand\n\n")[1]).toContain("`color.brand.primary`");
    expect(colors.match(/`color.base`/g)).toHaveLength(1);
    expect(colors.match(/`color.brand.primary`/g)).toHaveLength(1);
  });

  it("is a Razorwind Plugin", () => {
    const plugin = generate({});
    expect(plugin.name).toBe("docgen:generate");
    expect(typeof plugin.generate).toBe("function");
  });

  it("generates MDX documentation from the schema", async () => {
    const plugin = generate({ outputPath: "docs/design-system" });
    const documents = await plugin.generate!(spec, {} as never);

    expect(Object.keys(documents)).toEqual(
      expect.arrayContaining([
        "docs/design-system/index.mdx",
        "docs/design-system/tokens/color.mdx",
        "docs/design-system/tokens/font.mdx",
        "docs/design-system/tokens/spacing.mdx",
        "docs/design-system/registry/ui.mdx",
        "docs/design-system/registry/components.mdx",
        "docs/design-system/registry/pages.mdx",
        "docs/design-system/registry/blocks.mdx",
        "docs/design-system/icons.mdx",
        "docs/design-system/tokens.json",
        "docs/design-system/INSTALL.md"
      ])
    );

    const index =
      documents["docs/design-system/index.mdx"]?.chunks?.[0]?.content;
    expect(index).toContain("# Acme Design System");
    expect(index).toContain("./tokens/color.mdx");
    expect(index).toContain("./registry/ui.mdx");
    expect(index).toContain("./icons.mdx");
    expect(index).not.toContain("./registry.mdx");

    const colors =
      documents["docs/design-system/tokens/color.mdx"]?.chunks?.[0]?.content;
    expect(colors).toContain(
      "| Preview | Token | Type | Value | CSS Variable |"
    );
    expect(colors).toContain("`color.primary`");
    expect(colors).toContain("#0066cc");
    expect(colors).toContain("`--ads-color-primary`");
    expect(colors).toContain("Brand primary");

    expect(documents["docs/design-system/registry.mdx"]).toBeUndefined();

    const ui =
      documents["docs/design-system/registry/ui.mdx"]?.chunks?.[0]?.content;
    expect(ui).toContain("# UI Primitives");
    expect(ui).toContain("## Button");
    expect(ui).toContain("Displays a button or a component");
    expect(ui).toContain("`@radix-ui/react-slot`");
    expect(ui).toContain("`registry/ui/button.tsx`");
    expect(ui).toContain("### Usage");
    expect(ui).toContain("#### Default");
    expect(ui).toContain("A primary button.");
    expect(ui).toContain("```tsx");
    expect(ui).toContain("<Button>Click</Button>");

    const components =
      documents["docs/design-system/registry/components.mdx"]?.chunks?.[0]
        ?.content;
    expect(components).toContain("## Login Form");
    expect(components).toContain("### Registry Dependencies");
    expect(components).toContain("`components/login-form.tsx`");

    const blocks =
      documents["docs/design-system/registry/blocks.mdx"]?.chunks?.[0]?.content;
    expect(blocks).toContain("**Categories:** `marketing`");
    expect(blocks).toContain("Use above the fold.");

    // hooks have no dedicated page
    expect(documents["docs/design-system/registry/hooks.mdx"]).toBeUndefined();

    const icons =
      documents["docs/design-system/icons.mdx"]?.chunks?.[0]?.content;
    expect(icons).toContain("# Icons");
    expect(icons).toContain("## Home");
    expect(icons).toContain("`navigation`");
    expect(icons).toContain("assets/icons/light/home.svg");
    expect(icons).toContain("### Preview");
  });

  it("renders props tables for components and icons", async () => {
    const plugin = generate({ outputPath: "docs/design-system" });
    const documents = await plugin.generate!(
      {
        ...spec,
        components: {
          ...spec.components,
          button: {
            ...spec.components.button,
            properties: {
              ButtonProps: [
                {
                  name: "variant",
                  type: '"primary" | "ghost"',
                  default: '"primary"',
                  required: false,
                  description: "Visual style."
                },
                {
                  name: "onClick",
                  type: "(event: MouseEvent<HTMLButtonElement>) => void",
                  required: true,
                  deprecated: true
                }
              ]
            }
          }
        },
        icons: {
          home: {
            ...spec.icons.home,
            properties: {
              IconProps: [{ name: "size", type: "number", required: false }],
              IconSvgProps: [{ name: "title", type: "string", required: true }]
            }
          }
        }
      } as never,
      {} as never
    );

    const ui =
      documents["docs/design-system/registry/ui.mdx"]?.chunks?.[0]?.content;
    expect(ui).toContain(
      [
        "### Props",
        "",
        "| Prop | Type | Default | Required | Description |",
        "| --- | --- | --- | --- | --- |",
        '| `variant` | `"primary" \\| "ghost"` | `"primary"` | No | Visual style. |',
        "| ~~`onClick`~~ | `(event: MouseEvent<HTMLButtonElement>) => void` | — | Yes | **Deprecated.** |"
      ].join("\n")
    );
    // A single props type needs no per-type heading
    expect(ui).not.toContain("#### `ButtonProps`");

    const icons =
      documents["docs/design-system/icons.mdx"]?.chunks?.[0]?.content;
    expect(icons).toContain("#### `IconProps`");
    expect(icons).toContain("| `size` | `number` | — | No | — |");
    expect(icons).toContain("#### `IconSvgProps`");
  });

  it("renders absolute registry file paths relative to the generation cwd", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "razorwind-docgen-paths-"));

    try {
      const documents = generateDocs(
        {
          ...spec,
          components: {
            ...spec.components,
            button: {
              ...spec.components.button,
              files: [{ path: join(cwd, "registry/ui/button.tsx"), type: "ui" }]
            }
          }
        } as Schema,
        { outputPath: "out" },
        cwd
      );
      const content = documents["out/registry/ui.mdx"]?.chunks?.[0]?.content;

      expect(content).toContain("`registry/ui/button.tsx`");
      expect(content).not.toContain(cwd);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  it("renders catalog and workspace dependency versions", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "razorwind-docgen-"));

    try {
      await mkdir(join(cwd, "packages", "core"), { recursive: true });
      await writeFile(
        join(cwd, "pnpm-workspace.yaml"),
        `packages:\n  - packages/*\ncatalog:\n  react-dom: ^19.2.0\ncatalogs:\n  tooling:\n    vitest: ~4.1.11\n`
      );
      await writeFile(
        join(cwd, "packages", "core", "package.json"),
        JSON.stringify({ name: "@acme/core", version: "1.2.3" })
      );

      const plugin = generate({ outputPath: "out" });
      const documents = await plugin.generate!(
        {
          ...spec,
          components: {
            button: {
              ...spec.components.button,
              dependencies: {
                "@acme/core": "workspace:*",
                "react-dom": "catalog:"
              },
              registryDependencies: { vitest: "catalog:tooling" }
            }
          }
        },
        { cwd } as never
      );
      const content = documents["out/registry/ui.mdx"]?.chunks?.[0]?.content;

      expect(content).toContain("`@acme/core@1.2.3`");
      expect(content).toContain("`react-dom@^19.2.0`");
      expect(content).toContain("`vitest@~4.1.11`");
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  it("shows guideline set content in the preview component", () => {
    const documents = generateDocs(
      {
        ...spec,
        guidelines: {
          buttons: {
            title: "Buttons",
            format: "mdx",
            content: {
              prefer: { label: "Prefer", content: "<A />" },
              avoid: { label: "Avoid", content: "<B />" }
            }
          }
        }
      } as Schema,
      {
        outputPath: "out",
        guidelinePreview: {
          component: "Guide.Preview",
          import: 'import { Guide } from "@acme/guide";'
        }
      }
    );
    const page = Object.entries(documents).find(([path]) =>
      /buttons\.mdx$/i.test(path)
    )?.[1]?.chunks?.[0]?.content;

    expect(page).toContain('import { Guide } from "@acme/guide";');
    expect(page).toContain(
      '<Guide.Preview theme="success">\n\n<A />\n\n</Guide.Preview>'
    );
    expect(page).toContain(
      '<Guide.Preview theme="danger">\n\n<B />\n\n</Guide.Preview>'
    );
  });

  it("skips the registry page when requested", () => {
    const documents = generateDocs(spec, {
      outputPath: "out",
      skipRegistry: true
    });

    expect(documents["out/registry.mdx"]).toBeUndefined();
    expect(documents["out/registry/ui.mdx"]).toBeUndefined();
    expect(documents["out/index.mdx"]?.chunks?.[0]?.content).not.toContain(
      "registry.mdx"
    );
    expect(documents["out/index.mdx"]?.chunks?.[0]?.content).not.toContain(
      "./registry/"
    );
    expect(documents["out/icons.mdx"]).toBeDefined();
  });

  it("skips icons when requested", () => {
    const documents = generateDocs(spec, {
      outputPath: "out",
      skipIcons: true
    });

    expect(documents["out/icons.mdx"]).toBeUndefined();
    expect(documents["out/index.mdx"]?.chunks?.[0]?.content).not.toContain(
      "./icons.mdx"
    );
  });

  it("writes a fonts page from spec.fonts", () => {
    const documents = generateDocs(
      {
        ...spec,
        fonts: {
          inter: {
            name: "inter",
            title: "Inter",
            source: "google",
            family: "Inter",
            role: "sans"
          }
        }
      },
      { outputPath: "out" }
    );

    expect(documents["out/fonts.mdx"]).toBeDefined();
    const fonts = documents["out/fonts.mdx"]?.chunks?.[0]?.content;
    expect(fonts).toContain("Inter");
    expect(fonts).toContain("./fonts/inter.mdx");
    expect(documents["out/index.mdx"]?.chunks?.[0]?.content).toContain(
      "./fonts.mdx"
    );
  });

  it("writes a dedicated page per font with a size specimen", () => {
    const documents = generateDocs(
      {
        ...spec,
        fonts: {
          inter: {
            name: "inter",
            title: "Inter",
            source: "google",
            family: "Inter",
            role: "sans",
            weights: [400, 700]
          },
          jakarta: {
            name: "jakarta",
            title: "Plus Jakarta Sans",
            source: "local",
            family: "Plus Jakarta Sans",
            files: [
              {
                path: "assets/fonts/PlusJakartaSans-Regular.woff2",
                format: "woff2",
                weight: 400,
                style: "normal"
              }
            ]
          }
        }
      },
      { outputPath: "out" }
    );

    expect(documents["out/fonts/inter.mdx"]).toBeDefined();
    expect(documents["out/fonts/jakarta.mdx"]).toBeDefined();

    const inter = documents["out/fonts/inter.mdx"]?.chunks?.[0]?.content;
    const characterSet =
      "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm Nn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz 0123456789";
    expect(inter).toContain("# Inter");
    expect(inter).toContain("`google`");
    expect(inter).toContain("`400`");
    expect(inter).toContain("### Character Set");
    expect(inter).toContain(characterSet);
    expect(inter?.split(characterSet)).toHaveLength(2);
    expect(inter).toContain("### Specimen");
    expect(inter).toContain('fontSize: "12px"');
    expect(inter).toContain('fontSize: "72px"');
    expect(inter).toContain("The quick brown fox jumps over the lazy dog");
    expect(inter).toContain("### Weights");
    expect(inter).toContain("fontWeight: 400,");
    expect(inter).toContain("fontWeight: 700,");
    expect(inter).not.toContain("fontWeight: 500,");
    expect(inter).toContain(">400 · Regular</span>");
    expect(inter).toContain(">700 · Bold</span>");
    expect(inter?.indexOf("### Specimen")).toBeLessThan(
      inter?.indexOf("### Weights") ?? -1
    );

    const jakarta = documents["out/fonts/jakarta.mdx"]?.chunks?.[0]?.content;
    expect(jakarta).toContain("# Plus Jakarta Sans");
    expect(jakarta).toContain("### Specimen");
    expect(jakarta).toContain("### Weights");
    expect(jakarta).toContain(">400 · Regular</span>");
    expect(jakarta).toContain("### Files");
    expect(jakarta).toContain("assets/fonts/PlusJakartaSans-Regular.woff2");
  });

  it("resolves the font weights previewed in the weight specimen", () => {
    expect(
      resolveFontWeights({ source: "google", weights: [700, "400", 400] })
    ).toEqual([400, 700]);
    expect(
      resolveFontWeights({
        source: "google",
        weights: ["300", "800"],
        variable: true
      })
    ).toEqual([300, 400, 500, 600, 700, 800]);
    expect(resolveFontWeights({ source: "google", variable: true })).toEqual([
      100, 200, 300, 400, 500, 600, 700, 800, 900
    ]);
    expect(
      resolveFontWeights({
        source: "local",
        files: [
          { path: "a.woff2", weight: "bold" },
          { path: "b.woff2", weight: 300 },
          { path: "c.woff2", weight: "normal" }
        ],
        sources: [{ path: "d.designspace", format: "designspace", weight: 900 }]
      })
    ).toEqual([300, 400, 700, 900]);
    expect(
      resolveFontWeights({
        source: "local",
        files: [{ path: "variable.woff2", weight: "250 750" }]
      })
    ).toEqual([250, 300, 400, 500, 600, 700, 750]);
    expect(
      resolveFontWeights({ source: "local", files: [{ path: "a.woff2" }] })
    ).toEqual([400]);
    expect(resolveFontWeights({ source: "google" })).toEqual([400]);
  });

  it("closes specimen expressions before rendering the font files table", () => {
    const documents = generateDocs(
      {
        ...spec,
        fonts: {
          jakarta: {
            name: "jakarta",
            title: "Plus Jakarta Sans",
            source: "local",
            family: "Plus Jakarta Sans",
            files: [
              {
                path: "assets/fonts/PlusJakartaSans-Regular.woff2",
                format: "woff2"
              }
            ]
          }
        }
      },
      { outputPath: "out" }
    );

    const jakarta = documents["out/fonts/jakarta.mdx"]?.chunks?.[0]?.content;

    expect(jakarta).toContain(
      '>{"The quick brown fox jumps over the lazy dog"}</div>\n\n### Files\n\n| Path | Format | Weight | Style |'
    );
  });

  it("renders local font file paths from the configured asset CDN", async () => {
    const plugin = generate({ outputPath: "out" });
    const documents = await plugin.generate!(
      {
        ...spec,
        fonts: {
          jakarta: {
            name: "jakarta",
            title: "Plus Jakarta Sans",
            source: "local",
            files: [
              {
                path: "assets/fonts/Plus Jakarta Sans.woff2",
                format: "woff2"
              }
            ]
          }
        }
      },
      {
        cwd: process.cwd(),
        fontAssetsUrl: "https://cdn.acme.test/fonts"
      } as never
    );

    expect(documents["out/fonts/jakarta.mdx"]?.chunks?.[0]?.content).toContain(
      "https://cdn.acme.test/fonts/jakarta/Plus%20Jakarta%20Sans.woff2"
    );
  });

  it("skips fonts when requested", () => {
    const documents = generateDocs(
      {
        ...spec,
        fonts: {
          inter: {
            name: "inter",
            title: "Inter",
            source: "google",
            family: "Inter"
          }
        }
      },
      { outputPath: "out", skipFonts: true }
    );

    expect(documents["out/fonts.mdx"]).toBeUndefined();
    expect(documents["out/index.mdx"]?.chunks?.[0]?.content).not.toContain(
      "./fonts.mdx"
    );
  });

  it("generateDocs mirrors the plugin generate output", async () => {
    const plugin = generate({ outputPath: "out" });
    const fromPlugin = await plugin.generate!(spec, {} as never);
    const fromHelper = generateDocs(spec, { outputPath: "out" });

    expect(fromPlugin["out/tokens.json"]?.chunks?.[0]?.content).toEqual(
      fromHelper["out/tokens.json"]?.chunks?.[0]?.content
    );
  });
});
