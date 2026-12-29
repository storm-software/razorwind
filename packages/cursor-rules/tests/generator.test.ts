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
import cursorRules, { generateCursorRules, renderRule } from "../src";

const emptySpec = {
  name: "@acme/system",
  title: "Acme",
  tokens: {},
  components: {},
  icons: {},
  fonts: {}
} satisfies Schema;

function render(spec: unknown, options = {}): Record<string, string> {
  return Object.fromEntries(
    Object.entries(generateCursorRules(spec as Schema, options, "/repo")).map(
      ([path, document]) => [
        path,
        document.chunks!.map(chunk => chunk.content).join("")
      ]
    )
  );
}

describe("renderRule", () => {
  it("writes quoted descriptions and unquoted, comma-separated globs", () => {
    expect(
      renderRule({
        description: 'Forms: use "Field"\nalways',
        globs: ["**/*.tsx", "src/**"],
        content: "Body\n"
      })
    ).toBe(
      '---\ndescription: "Forms: use \\"Field\\" always"\nglobs: **/*.tsx, src/**\nalwaysApply: false\n---\n\nBody\n'
    );
  });
});

describe("generateCursorRules", () => {
  it("writes nothing for an empty schema", () => {
    expect(render(emptySpec)).toEqual({});
  });

  it("writes one rule per token group with the values of each theme", () => {
    const rules = render({
      ...emptySpec,
      tokens: {
        base: { spacing: { sm: { $type: "dimension", $value: "8px" } } },
        light: {
          color: {
            $type: "color",
            bg: { $value: "#ffffff", $description: "Page\nbackground" },
            brand: { $value: "#0066cc" },
            hidden: { $value: "#ff00ff", skipDocs: true }
          }
        },
        dark: {
          color: {
            $type: "color",
            bg: { $value: "#000000" },
            brand: { $value: "#0066cc" }
          }
        },
        darkHighContrast: {
          color: { $type: "color", bg: { $value: "#010101" } }
        }
      }
    });

    expect(Object.keys(rules)).toEqual([
      ".cursor/rules/system-tokens-color.mdc",
      ".cursor/rules/system-tokens-spacing.mdc"
    ]);
    const color = rules[".cursor/rules/system-tokens-color.mdc"];
    expect(color).toContain(
      "- `color.bg`: light `#ffffff`, dark `#000000` — Page background\n- `color.brand`: `#0066cc`\n"
    );
    expect(color).not.toMatch(/hidden|#010101/);
    expect(rules[".cursor/rules/system-tokens-spacing.mdc"]).toContain(
      "- `spacing.sm`: `8px`"
    );
  });

  it("writes component, icon and font rules", () => {
    const rules = render(
      {
        ...emptySpec,
        components: {
          button: {
            name: "button",
            title: "Button",
            type: "component",
            description: "Triggers an action (Button.Icon). Supports variants.",
            files: [{ path: "/repo/src/button.tsx" }],
            usage: [{ path: "/repo/src/usage/basic.tsx" }]
          }
        },
        icons: {
          b: { name: "bell", title: "Bell", category: "status" },
          a: { name: "alert", title: "Alert", category: "status" }
        },
        fonts: {
          inter: {
            name: "inter",
            title: "Inter",
            source: "google",
            role: "body",
            weights: [400, 700]
          }
        }
      },
      { outputPath: "rules", prefix: "Acme UI" }
    );

    expect(rules["rules/acme-ui-components.mdc"]).toContain(
      "- `button`: `src/button.tsx`, `src/usage/basic.tsx` — Triggers an action (Button.Icon).\n"
    );
    expect(rules["rules/acme-ui-icons.mdc"]).toContain(
      "- Status: `alert`, `bell`"
    );
    expect(rules["rules/acme-ui-fonts.mdc"]).toContain(
      "- `inter`: family `Inter`; role `body`; weights `400`, `700`"
    );
  });

  it("splits components by category", () => {
    const component = (name: string, category?: string) => ({
      name,
      title: name,
      type: "component",
      category
    });
    const rules = render({
      ...emptySpec,
      components: {
        table: component("table", "Data Display"),
        badge: component("badge", "data-display"),
        input: component("input", "forms"),
        slot: component("slot")
      }
    });

    expect(Object.keys(rules)).toEqual([
      ".cursor/rules/system-components.mdc",
      ".cursor/rules/system-components-data-display.mdc",
      ".cursor/rules/system-components-forms.mdc"
    ]);
    const dataDisplay =
      rules[".cursor/rules/system-components-data-display.mdc"];
    expect(dataDisplay).toContain(
      'description: "Acme data display components.'
    );
    expect(dataDisplay).toContain("# Acme Data Display Components");
    expect(dataDisplay).toContain("- `badge`\n- `table`\n");
    expect(rules[".cursor/rules/system-components.mdc"]).toMatch(/- `slot`\n$/);
  });

  it("writes one rule per guideline, scoped by its front matter", () => {
    const rules = render({
      ...emptySpec,
      guidelines: {
        voice: {
          title: "Voice",
          content: "Be brief.",
          data: { alwaysApply: true }
        },
        patterns: {
          forms: {
            title: "Forms",
            description: "Label every field.",
            content: "# Forms\n\n## Labels",
            data: { globs: "src/forms/**" }
          }
        }
      }
    });

    expect(rules[".cursor/rules/system-guidelines-voice.mdc"]).toContain(
      "alwaysApply: true"
    );
    expect(rules[".cursor/rules/system-guidelines-patterns-forms.mdc"]).toBe(
      '---\ndescription: "Acme guideline: Forms. Label every field."\nglobs: src/forms/**\nalwaysApply: false\n---\n\n# Forms\n\nLabel every field.\n\n### Labels\n'
    );
  });

  it("rejects rules that would overwrite each other", () => {
    const guideline = { title: "A", content: "A" };

    expect(() =>
      render({
        ...emptySpec,
        guidelines: { "a-b": guideline, a: { b: guideline } }
      })
    ).toThrow(/two rules/);
  });
});

it("runs once for all themes", () => {
  expect(cursorRules()).toMatchObject({
    name: "cursor-rules",
    themeGeneration: "combined"
  });
});
