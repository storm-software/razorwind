# Razorwind Guidelines Playground

A design system whose guidelines are Markdown files, rendered by the docgen,
llms, and DESIGN.md generators.

## Quick Features

- Loads a folder of Markdown guidelines, including sub-folders, through
  `guidelinesPath`.
- Covers each supported file layout.
- Reuses the design tokens of the sibling [`tokens`](../tokens) playground.

| File                               | Shows                                                      |
| ---------------------------------- | ---------------------------------------------------------- |
| `guidelines/voice-and-tone.md`     | A free-form guideline with frontmatter                     |
| `guidelines/accessibility.md`      | Multiple guidelines in one file, using `Content`           |
| `guidelines/components/buttons.md` | A single guideline with every property                     |
| `guidelines/components/cards.mdx`  | JSX components as `Prefer` and `Avoid` content             |
| `guidelines/components/dialogs.md` | A list of `Content` and several `Prefer` and `Avoid` pairs |
| `guidelines/components/forms.md`   | Multiple guidelines in a sub-folder                        |
| `guidelines/foundations/color.md`  | `Prefer` and `Avoid` with a description and an image       |

The format is described in the
[core configuration docs](../../packages/core/docs/configuration.md#guideline-files).

## Installation

This is a private workspace playground, not a published package. Clone the
repository and install dependencies from its root:

```sh
pnpm install
```

## Usage

Generate the artifacts from the repository root:

```sh
pnpm nx run playground-guidelines:generate
```

The results are written to `generated/`:

- `docs/guidelines/`: one MDX page per guideline
- `llms/`: `llms.txt` and its companion documents
- `DESIGN.md`: the design specification, with a Guidelines section

## Development

Edit or add files under `guidelines/`, then rerun the generate target and
inspect the ignored `generated/` directory.
