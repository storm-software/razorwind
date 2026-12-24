---
title: Configure Razorwind
description: Choose a config file, set source paths, and register plugins.
documentType: reference
---

# Configure Razorwind

Call `defineConfig` from `@razorwind/core`. The function returns the value you pass. The export may be an object, an array of objects, a promise, or a function. A function receives `{ cwd, mode }`. When `mode` is omitted, that argument is `"development"`.

An array is one generation run per item.

## File lookup

`resolveConfigs` picks the first existing path:

1. `configFile`, when that path exists.
2. `razorwind.<mode>.ts`, `.js`, `.mts`, `.mjs`, `.cjs`, `.cts`, `.json`, `.yaml`, then `.yml`.
3. `razorwind.config.ts`, `.js`, `.mts`, `.mjs`, `.cjs`, `.cts`, `.json`, `.yaml`, then `.yml`.

If you omit `mode`, the second step looks for `razorwind.undefined.*`. Those files are skipped when they are absent, and lookup continues at `razorwind.config.*`.

## Merge order

The first source wins.

1. Execute or CLI options. Core removes `tokensPath`, `componentsPath`, `iconsPath`, `fontsPath`, `guidelinesPath`, and `fontAssetsUrl` from those options when the config item already sets them.
2. The loaded config item.
3. Other workspace layers from `c12`, including `.razorwindrc`, the `razorwind` key in `package.json`, and `extends`. The main config file is not merged a second time.
4. The config directory from the Razorwind environment paths.
5. A Razorwind config in the home directory.

`componentsPath` defaults to the current working directory. `plugins` defaults to an empty array. `verbose` becomes true only when the execute options or the user config set `verbose` to true.

## Source options

### `Options`

Declared in `core/src/types/config.ts`.

| Option | Required | Type | Description |
| --- | --- | --- | --- |
| `configFile` | No | `string` | The directory or file containing a Razorwind configuration file. If not provided, the application will look for a configuration file in the following order: - `razorwind.config.ts` - `razorwind.config.js` - `razorwind.config.mts` - `razorwind.config.mjs` - `razorwind.config.cjs` |
| `componentsPath` | No | `string \| string[]` | The path(s) to directories containing component directories or files. |
| `iconsPath` | No | `string \| string[]` | The path(s) to directories containing icon assets or icon directories. |
| `fontsPath` | No | `string \| string[]` | The path(s) to directories containing font files or font directories. |
| `fontAssetsUrl` | No | `string` | Absolute HTTP(S) base URL used for local font asset references emitted by generators. Each file is `{fontAssetsUrl}/{font.name}/{filename}`. |
| `tokensPath` | No | `string \| string[]` | Default: "tokens.json" (or "tokens" directory) |
| `guidelinesPath` | No | `string \| string[]` | The path(s) to guideline files (Markdown, JSON, YAML, or TOML) or directories containing them. See [Guideline files](#guideline-files). |
| `mode` | No | `"development" \| "test" \| "production"` | The mode to use for the configuration. Default: "production" |
| `verbose` | No | `boolean` | When true, Style Dictionary runs with `log.verbosity: "verbose"`. Overrides `log.verbosity` on a Style Dictionary config, matching the Style Dictionary CLI `--verbose` flag. When omitted or false, config `log.verbosity` (or Style Dictionary defaults) still apply. Default: false |
| `splitThemes` | No | `boolean` | Whether to split multi-file token sources into a record keyed by theme. When `true`, each resolved source file is inspected for a theme-like basename. The recognized names include (case-insensitive): - `light` - `dark` - `dim` - `dimmed` - `high-contrast` - `hc` - `highContrast` |

`splitThemes` splits theme files only when the value is `true`. The type comment says the default is true. The loader does not apply that default. Set `splitThemes: true` when you want the split.

Theme file names match this basename pattern: `light`, `dark`, `dim`, `dimmed`, `high-contrast`, `hc`, `protanopia`, `deuteranopia`, `tritanopia`, `achromatopsia`, `achromatomaly`, `monochrome`, `monochromatic`, `grayscale`, `greyscale`, `bw`, `black-and-white`, `black-white`, `blackWhite`, `default`, `base`, and `theme`. A suffix after `.`, `_`, or `-` is allowed. The shared `base` set is not written as its own theme.

Token directories expand to `**/*.{json,json5,jsonc,yaml,yml,toml,css,js,mjs,cjs,ts,mts,cts}`.

## Guideline files

`guidelinesPath` accepts Markdown (`.md`, `.mdx`, `.markdown`), JSON (`.json`, `.jsonc`, `.json5`), YAML, and TOML files, or directories containing them. A guideline has `content`: text, a `prefer` and `avoid` pair, or a list that combines them. `version`, `description`, `data`, and `related` are optional. Unrecognized attributes are kept in `data`.

- A file with one guideline is keyed by its file name.
- A file with several guidelines becomes a group keyed by its file name. If `guidelinesPath` points directly at that file, its guidelines are added at the top level.
- Sub-directories become nested groups.

In Markdown, the guideline title is a heading, the text right below it is the description, and every other property is a sub-heading:

```md
# Buttons

How to use buttons.

## Prefer

One primary button per view.

## Avoid

Stacking primary buttons.

## Version

1.0.0

## Related

- links

## Data

owner: design
```

The text below `Prefer` and `Avoid` is their content: Markdown, or the URL of an image, video, or other media. To add a description, put it right below the heading and move the content under a `Content` sub-heading:

```md
## Prefer

Keep one clear call to action.

### Content

https://example.com/buttons-prefer.png
```

Use a `Content` sub-heading for free-form text. `Content`, `Prefer`, and `Avoid` can be combined and repeated, and are kept in document order. Each `Prefer` needs an `Avoid` next to it:

```md
# Dialogs

## Content

Dialogs interrupt people, so use them sparingly.

## Prefer

A dialog to confirm a destructive action.

## Avoid

A dialog to show a success message.

## Content

Return focus to the element that opened the dialog.
```

`Data` accepts a YAML mapping or a fenced `json`, `yaml`, or `toml` block. Headings above guidelines become groups, except for a single top-level heading, which is treated as the document title. A file without these sub-headings is one guideline whose content is the whole file. Frontmatter applies only to files with a single guideline.

### JSX content

`.mdx` files can use JSX components in any guideline text, such as `Content`, `Prefer`, or `Avoid`:

```mdx
import { Button } from "../src/button";

# Buttons

## Prefer

<Button variant="primary">Save</Button>

## Avoid

<Button variant="primary" disabled>
  Save
</Button>
```

The `import` and `export` statements apply to every guideline in the file. The docgen and Storybook generators add them to each guideline page and rewrite relative paths to match its location. Text-only outputs, such as `llms.txt` and `DESIGN.md`, show the JSX source.

`.mdx` files must be valid MDX: escape a literal `{` or `<`, or use a code span. For data files and inline guidelines, set `format: "mdx"` and put the statements in `imports`. Relative paths in the `imports` of inline guidelines are not rewritten.

### Data files

The same guideline in YAML, where a missing `title` falls back to the title-cased key:

```yaml
buttons:
  description: How to use buttons.
  prefer: One primary button per view.
  avoid:
    description: Competing actions slow people down.
    content: https://example.com/buttons-avoid.png
  version: 1.0.0
  related: [links]
  data:
    owner: design
```

Top-level `prefer` and `avoid` are shorthand for a `content` with both. Use a list to combine several parts:

```yaml
dialogs:
  content:
    - Dialogs interrupt people, so use them sparingly.
    - prefer: A dialog to confirm a destructive action.
      avoid: A dialog to show a success message.
    - Return focus to the element that opened the dialog.
```

A plain `prefer` or `avoid` value is shorthand for an object with only `content`. The `Prefer` and `Avoid` labels are filled in for you. `content` can also be structured data, which generators render as a JSON code block.

## Identity and inline data

These fields sit on `UserConfig` in addition to the source options:

| Field | Purpose |
| --- | --- |
| `name`, `title`, `version`, `description` | Design-system identity copied onto the schema. |
| `author`, `license`, `repository`, `homepage`, `logo`, `tags` | Metadata for generators that read the schema. |
| `tokens`, `components`, `icons`, `fonts`, `guidelines` | Inline data. Inline tokens are used when the value is not empty, instead of `tokensPath`. |
| `plugins` | Plugin objects. Nested `plugins` arrays are flattened. The first plugin with a given `name` is kept. |

## Plugin contract

A plugin may set `parsers`, `preprocessors`, `extract`, `validate`, `generate`, and `themeGeneration`.

`themeGeneration` defaults to `"split"`. Split plugins run once per theme. Output paths gain `-<theme>` before the extension. `"combined"` plugins run once on the full token record.

Built-in Style Dictionary parsers are `razorwind-json`, `razorwind-yaml`, `razorwind-toml`, and `razorwind-css`. Plugin parsers are registered with those hooks.
