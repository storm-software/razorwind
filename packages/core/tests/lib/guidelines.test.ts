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

import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadGuidelines,
  overlayGuidelines,
  parseGuidelineData,
  parseGuidelineMarkdown
} from "../../src/lib/guidelines";
import type { Guideline } from "../../src/schema/guidelines";
import { guidelinesSchema } from "../../src/schema/guidelines";
import { escapeMdx } from "../../src/utils/escape-mdx";
import {
  groupGuidelines,
  renderGuidelineBody
} from "../../src/utils/group-guidelines";
import {
  renderGuidelineImports,
  renderGuidelineMdxBody
} from "../../src/utils/guideline-mdx";

describe("parseGuidelineMarkdown", () => {
  it("moves name / version to top-level fields and keeps the rest in data", () => {
    expect(
      parseGuidelineMarkdown(
        "buttons",
        "---\nname: Button Usage\nversion: 2\ntags: [cta]\nowner: design\n---\n\n# Buttons\n"
      )
    ).toEqual({
      title: "Button Usage",
      version: "2",
      content: "# Buttons",
      data: { tags: ["cta"], owner: "design" }
    });
  });

  it("title-cases the id when frontmatter has no name", () => {
    expect(parseGuidelineMarkdown("empty-states", "Body.")).toEqual({
      title: "Empty States",
      content: "Body."
    });
  });

  it("reads every property from sub-headings", () => {
    expect(
      parseGuidelineMarkdown(
        "file-name",
        `# Buttons

How to use buttons.

## Prefer

One primary button.

### Example

\`\`\`md
## Avoid
\`\`\`

## Avoid

Stacking buttons.

## Version

1.0.0

## Related

- links
- forms

## Data

\`\`\`json
{ "owner": "design" }
\`\`\`

## Rationale

Focus.
`
      )
    ).toEqual({
      title: "Buttons",
      description: "How to use buttons.",
      content: {
        prefer: {
          label: "Prefer",
          content: "One primary button.\n\n# Example\n\n```md\n## Avoid\n```"
        },
        avoid: { label: "Avoid", content: "Stacking buttons." }
      },
      version: "1.0.0",
      related: ["links", "forms"],
      data: { owner: "design", rationale: "Focus." }
    });
  });

  it("reads multiple guidelines and heading groups", () => {
    expect(
      parseGuidelineMarkdown(
        "all",
        `# Guidelines

## Voice

### Content

Be direct.

## Form Controls

### Empty States

#### Prefer

A next step.

#### Avoid

Blank screens.

#### Data

- owner: design
- level: 2

## Notes

Free-form.
`
      )
    ).toEqual({
      voice: { title: "Voice", content: "Be direct." },
      "form-controls": {
        "empty-states": {
          title: "Empty States",
          content: {
            prefer: { label: "Prefer", content: "A next step." },
            avoid: { label: "Avoid", content: "Blank screens." }
          },
          data: { owner: "design", level: 2 }
        }
      },
      notes: { title: "Notes", content: "Free-form." }
    });
  });

  it("uses the file name when fields have no name heading", () => {
    expect(
      parseGuidelineMarkdown("buttons", "Intro.\n\n## Prefer\nA\n\n## Avoid\nB")
    ).toEqual({
      title: "Buttons",
      description: "Intro.",
      content: {
        prefer: { label: "Prefer", content: "A" },
        avoid: { label: "Avoid", content: "B" }
      }
    });
  });

  it("splits prefer / avoid into description and content", () => {
    expect(
      parseGuidelineMarkdown(
        "a",
        "# A\n## Prefer\nWhy.\n### Content\nhttps://x.dev/a.png\n## Avoid\n### Content\nNo."
      )
    ).toEqual({
      title: "A",
      content: {
        prefer: {
          label: "Prefer",
          description: "Why.",
          content: "https://x.dev/a.png"
        },
        avoid: { label: "Avoid", content: "No." }
      }
    });
  });

  it("keeps free-form documents with a content heading intact", () => {
    const source = "# Voice\n\n## Content\n\nA\n\n## Tone\n\nB";
    expect(parseGuidelineMarkdown("voice", source)).toEqual({
      title: "Voice",
      content: source
    });
  });

  it("rejects incomplete, duplicate and nested guidelines", () => {
    expect(() => parseGuidelineMarkdown("a", "# A\n## Prefer\nx")).toThrow(
      /avoid/
    );
    expect(() =>
      parseGuidelineMarkdown("a", "# A\n## Content\nx\n# A\n## Content\ny")
    ).toThrow(/Multiple guidelines/);
    expect(() =>
      parseGuidelineMarkdown(
        "a",
        "# A\n## Prefer\nx\n## Avoid\ny\n## B\n### Content\nz"
      )
    ).toThrow(/nested guideline/);
  });
});

describe("content lists", () => {
  const set = (prefer: string, avoid: string) => ({
    prefer: { label: "Prefer" as const, content: prefer },
    avoid: { label: "Avoid" as const, content: avoid }
  });
  const content = ["Intro.", set("A", "B"), set("C", "D"), "Outro."];

  it("keeps markdown content headings in document order", () => {
    const source = `# Dialogs

Why.

## Content

Intro.

## Prefer

A

## Avoid

B

## Version

2

## Avoid

D

## Prefer

C

## Content

Outro.
`;
    const guideline = parseGuidelineMarkdown("a", source);

    expect(guideline).toEqual({
      title: "Dialogs",
      description: "Why.",
      version: "2",
      content
    });
    expect(guidelinesSchema.parse({ guideline })).toEqual({ guideline });
  });

  it("rejects a prefer without its avoid", () => {
    for (const next of ["Prefer", "Content"]) {
      expect(() =>
        parseGuidelineMarkdown(
          "a",
          `# A\n## Prefer\nx\n## ${next}\ny\n## Avoid\nz`
        )
      ).toThrow(/at avoid/);
    }
  });

  it("reads lists and sets from data files", () => {
    expect(
      parseGuidelineData(
        "file",
        `list:
  content:
    - Intro.
    - { prefer: A, avoid: B }
    - { prefer: { content: C }, avoid: D }
    - Outro.
set:
  content: { prefer: A, avoid: B }
`,
        ".yaml"
      )
    ).toEqual({
      list: { title: "List", content },
      set: { title: "Set", content: set("A", "B") }
    });
    expect(() =>
      parseGuidelineData("a", "content: [{ prefer: x }]", ".yaml")
    ).toThrow(/at avoid/);
  });

  it("renders every part in order", () => {
    expect(
      renderGuidelineBody(
        { title: "A", content: ["# A\n\nIntro.", set("B", "C"), "# A"] },
        1
      )
    ).toBe("Intro.\n\n## Prefer\n\nB\n\n## Avoid\n\nC\n\n---\n\n## A");
  });

  it("replaces loaded content with inline content", () => {
    expect(
      overlayGuidelines(
        { a: { title: "Inline", content: ["x"] } },
        { a: { title: "A", version: "1", content }, b: { title: "B", content } }
      )
    ).toEqual({
      a: { title: "Inline", version: "1", content: ["x"] },
      b: { title: "B", content }
    });
  });
});

describe("MDX guidelines", () => {
  const imports = `import { Button } from "./button";
import "@acme/ui/styles.css";
export const Row = ({ children }) => {
  const gap = 4;

  return <div style={{ gap }}>{children}</div>;
};`;
  const source = `${imports}

# Buttons

## Prefer

<Row>
  <Button>Save</Button>
</Row>

## Avoid

Why not.

### Content

<Button {...{ primary: true }} />

\`\`\`tsx
import { x } from "./literal";
\`\`\`
`;

  it("keeps JSX as content and splits import / export statements", () => {
    expect(parseGuidelineMarkdown("a", source, "mdx")).toEqual({
      title: "Buttons",
      format: "mdx",
      imports,
      content: {
        prefer: {
          label: "Prefer",
          content: "<Row>\n  <Button>Save</Button>\n</Row>"
        },
        avoid: {
          label: "Avoid",
          description: "Why not.",
          content:
            '<Button {...{ primary: true }} />\n\n```tsx\nimport { x } from "./literal";\n```'
        }
      }
    });
  });

  it("adds the imports to every guideline and rejects invalid ones", () => {
    const guidelines = parseGuidelineMarkdown(
      "all",
      'import A from "a";\n\n# One\n\n<A />\n\n# Two\n\n## Content\n\n<A />',
      "mdx"
    );
    const shared = { format: "mdx", imports: 'import A from "a";' };
    expect(guidelines).toEqual({
      one: { title: "One", content: "<A />", ...shared },
      two: { title: "Two", content: "<A />", ...shared }
    });
    expect(guidelinesSchema.parse(guidelines)).toEqual(guidelines);
    expect(() =>
      parseGuidelineMarkdown("a", "import tokens first", "mdx")
    ).toThrow(/Invalid MDX import/);
  });

  it("resolves relative imports from the guideline file to the page", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-guidelines-"));
    await writeFile(join(dir, "buttons.mdx"), source);
    await writeFile(
      join(dir, "data.yaml"),
      `content: <A />\nformat: mdx\nimports: import A from "./a";`
    );
    const { buttons, data } = (await loadGuidelines({
      cwd: dir,
      options: { guidelinesPath: "." }
    } as Parameters<typeof loadGuidelines>[0])) as Record<string, Guideline>;

    const rendered = renderGuidelineImports(
      buttons!,
      join(dir, "docs", "guidelines", "buttons.mdx")
    );
    expect(rendered).toContain('from "../../button"');
    expect(rendered).toContain('import "@acme/ui/styles.css"');
    expect(renderGuidelineImports(data!, join(dir, "data.mdx"))).toBe(
      'import A from "./a";'
    );
  });

  it("only escapes the body of markdown guidelines", () => {
    const guideline = { title: "A", content: "<A b={1} />" };
    expect(renderGuidelineMdxBody(guideline, 1)).toBe("\\<A b=\\{1\\} />");
    expect(renderGuidelineMdxBody({ ...guideline, format: "mdx" }, 1)).toBe(
      "<A b={1} />"
    );
  });

  it("shows the content of set items in the preview component", () => {
    const preview = {
      component: "Guide.Preview",
      import: 'import { Guide } from "@acme/guide";'
    };
    const guideline: Guideline = {
      title: "A",
      format: "mdx",
      imports: 'import { A } from "a";',
      content: [
        "Rules.",
        {
          prefer: { label: "Prefer", description: "Do.", content: "<A />" },
          avoid: { label: "Avoid", content: '<img src={a} alt="A" />' }
        }
      ]
    };

    expect(renderGuidelineMdxBody(guideline, 1, preview)).toBe(
      [
        "Rules.",
        "## Prefer",
        "Do.",
        '<Guide.Preview theme="success">',
        "<A />",
        "</Guide.Preview>",
        "## Avoid",
        '<Guide.Preview theme="danger" padding={0}>',
        '<img src={a} alt="A" />',
        "</Guide.Preview>"
      ].join("\n\n")
    );
    expect(renderGuidelineMdxBody(guideline, 1)).not.toContain("Guide.Preview");
    expect(
      renderGuidelineMdxBody({ ...guideline, format: "md" }, 1, preview)
    ).not.toContain("Guide.Preview");

    const imports = `${guideline.imports}\n${preview.import}`;
    expect(renderGuidelineImports(guideline, "/a.mdx", preview)).toBe(imports);
    expect(
      renderGuidelineImports({ ...guideline, imports }, "/a.mdx", preview)
    ).toBe(imports);
    expect(
      renderGuidelineImports({ ...guideline, content: "" }, "/a.mdx", preview)
    ).toBe(guideline.imports);
  });
});

describe("parseGuidelineData", () => {
  const expected = {
    voice: { title: "Voice", content: "Be direct.", version: "2" },
    forms: {
      buttons: {
        title: "Button Usage",
        content: {
          prefer: { label: "Prefer", content: "One." },
          avoid: { label: "Avoid", content: "Two." }
        },
        related: ["links"],
        data: { owner: "design" }
      }
    }
  };

  it.each([
    [
      ".json",
      `{ "$schema": "x", "voice": { "content": "Be direct.", "version": 2 }, "forms": { "buttons": { "title": "Button Usage", "prefer": "One.", "avoid": "Two.", "related": ["links"], "owner": "design" } } }`
    ],
    [
      ".yaml",
      `voice:\n  content: Be direct.\n  version: 2\nforms:\n  buttons:\n    title: Button Usage\n    prefer: One.\n    avoid: Two.\n    related: [links]\n    data: { owner: design }\n`
    ],
    [
      ".toml",
      `[voice]\ncontent = "Be direct."\nversion = 2\n[forms.buttons]\nname = "Button Usage"\nprefer = "One."\navoid = "Two."\nrelated = ["links"]\ndata = { owner = "design" }\n`
    ]
  ])("parses %s and satisfies the schema", (extension, source) => {
    const guidelines = parseGuidelineData("file", source, extension);

    expect(guidelines).toEqual(expected);
    expect(guidelinesSchema.parse(guidelines)).toEqual(expected);
  });

  it("accepts full prefer / avoid items and requires their content", () => {
    expect(
      parseGuidelineData(
        "file",
        "a:\n  prefer: { description: Why., content: { gap: 4 } }\n  avoid: { label: Avoid, content: No. }",
        ".yaml"
      )
    ).toEqual({
      a: {
        title: "A",
        content: {
          prefer: { label: "Prefer", description: "Why.", content: { gap: 4 } },
          avoid: { label: "Avoid", content: "No." }
        }
      }
    });
    expect(() =>
      parseGuidelineData("a", "prefer: { description: x }\navoid: y", ".yaml")
    ).toThrow(/prefer.content/);
  });

  it("parses a single guideline and rejects mixed or invalid ones", () => {
    expect(parseGuidelineData("voice", "content: Hi", ".yml")).toEqual({
      title: "Voice",
      content: "Hi"
    });
    expect(() =>
      parseGuidelineData("a", "a: { content: x, prefer: y }", ".yaml")
    ).toThrow(/not both/);
    expect(() => parseGuidelineData("a", "- x", ".yaml")).toThrow(/Expected/);
  });
});

describe("loadGuidelines", () => {
  it("keys guidelines by file name and nests sub-directories", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-guidelines-"));
    await mkdir(join(dir, "components"));
    await writeFile(join(dir, "voice.md"), "Be direct.");
    await writeFile(join(dir, "notes.txt"), "ignored");
    await writeFile(join(dir, "components", "buttons.mdx"), "One primary.");

    const guidelines = await loadGuidelines({
      cwd: dir,
      options: { guidelinesPath: "." }
    } as Parameters<typeof loadGuidelines>[0]);

    expect(guidelines).toEqual({
      voice: { title: "Voice", content: "Be direct." },
      components: {
        buttons: { title: "Buttons", content: "One primary.", format: "mdx" }
      }
    });
    expect(
      groupGuidelines(guidelines).map(group => [
        group.title,
        group.guidelines.map(entry => entry.path)
      ])
    ).toEqual([
      ["", ["voice"]],
      ["Components", ["components/buttons"]]
    ]);
  });
});

describe("loadGuidelines with mixed files", () => {
  it("merges files and directories, and flattens directly referenced files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "razorwind-guidelines-"));
    await mkdir(join(dir, "docs", "forms"), { recursive: true });
    await writeFile(join(dir, "root.toml"), '[color]\ncontent = "Contrast."');
    await writeFile(join(dir, "docs", "forms.yaml"), "input: { content: A }");
    await writeFile(
      join(dir, "docs", "forms", "select.md"),
      "# Select\n## Prefer\nx\n## Avoid\ny"
    );

    expect(
      await loadGuidelines({
        cwd: dir,
        options: { guidelinesPath: ["root.toml", "docs"] }
      } as Parameters<typeof loadGuidelines>[0])
    ).toEqual({
      color: { title: "Color", content: "Contrast." },
      forms: {
        input: { title: "Input", content: "A" },
        select: {
          title: "Select",
          content: {
            prefer: { label: "Prefer", content: "x" },
            avoid: { label: "Avoid", content: "y" }
          }
        }
      }
    });
  });
});

describe("renderGuidelineBody", () => {
  it("renders the description, prefer / avoid and related sections", () => {
    expect(
      renderGuidelineBody(
        {
          title: "Buttons",
          description: "Usage.",
          content: {
            prefer: { label: "Prefer", content: "One.\n\n# Example" },
            avoid: { label: "Avoid", content: "Two." }
          },
          related: ["links"]
        },
        2
      )
    ).toBe(
      "Usage.\n\n### Prefer\n\nOne.\n\n#### Example\n\n### Avoid\n\nTwo.\n\n### Related\n\n- links"
    );
  });

  it("renders item descriptions, media URLs and data", () => {
    expect(
      renderGuidelineBody(
        {
          title: "Gap",
          content: {
            prefer: {
              label: "Prefer",
              description: "Why.",
              content: "https://x.dev/a.png?v=1"
            },
            avoid: { label: "Avoid", content: { gap: 4 } }
          }
        },
        1
      )
    ).toBe(
      '## Prefer\n\nWhy.\n\n![Gap (Prefer)](https://x.dev/a.png?v=1)\n\n## Avoid\n\n```json\n{\n  "gap": 4\n}\n```'
    );
  });

  it("drops a duplicate leading title and demotes headings outside fences", () => {
    expect(
      renderGuidelineBody(
        {
          title: "Voice",
          content: "# Voice\n\n## Tone\n\n```md\n# literal\n```"
        },
        1
      )
    ).toBe("### Tone\n\n```md\n# literal\n```");
  });
});

describe("escapeMdx", () => {
  it("escapes braces and tags outside fenced and inline code", () => {
    expect(
      escapeMdx("Use {token} or <br> but `{ok}`.\n```tsx\n<Button />\n```")
    ).toBe("Use \\{token\\} or \\<br> but `{ok}`.\n```tsx\n<Button />\n```");
  });
});
