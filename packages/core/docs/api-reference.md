---
title: Core API
description: Call defineConfig, resolve the config, and run the generator or a plugin hook.
documentType: reference
---

# Core API

## `defineConfig`

```ts
import { defineConfig } from "@razorwind/core";
```

Overloads accept `UserConfig`, `UserConfig[]`, a promise of either, or a function that returns either. The function is returned unchanged.

## `generator`

`generator` is a Power Plant generator. Its `input` hook calls `prepareGenerationRuns`. Its `generator` hook calls `generateAllPluginDocuments`. Its `output` hook renders pending screenshots, then writes the documents and images into the execution directory.

Import it from `@razorwind/core`.

## `resolveConfigs` and `resolveConfig`

```ts
import { resolveConfig, resolveConfigs } from "@razorwind/core";

const configs = await resolveConfigs(process.cwd(), {});
const first = await resolveConfig(process.cwd(), {});
```

`resolveConfigs(cwd, options)` returns one `Config` per array item. `resolveConfig` returns the first item.

`options` uses the `Options` fields in [Configuration](./configuration.md).

An empty config array throws: `Razorwind config array is empty. Provide at least one configuration object.`

## Prepare and generate

`prepareSpec` loads sources, runs every `extract` hook, then runs every `validate` hook when tokens are not empty. It throws when `plugins` is empty.

`generatePluginDocuments` runs `generate` hooks. Combined plugins run first, once. Split plugins then run per theme. `generateAllPluginDocuments` repeats that for each run and assigns documents in array order.

## Screenshots

`materializeScreenshots(documents, cwd?)` renders the screenshots that plugins requested. Call it when you run the generate functions yourself. The `generator` output hook already does.

```ts
import {
  generatePluginDocuments,
  materializeScreenshots,
  writeGeneratedDocuments
} from "@razorwind/core";

const pending = await generatePluginDocuments(spec, config);
const { documents, assets } = await materializeScreenshots(pending, config.cwd);
await writeGeneratedDocuments(documents, config.cwd, assets);
```

`assets` is a list of `{ path, bytes }` PNG files. If you skip this call, the documents have no screenshot links. A failed capture rejects before anything is written.

### `ScreenshotOptions`

Plugins that support screenshots accept `screenshots: true`, `false`, or this object.

| Option | Default | Description |
| --- | --- | --- |
| `directory` | `"screenshots"` | Image directory relative to the installation guide. It cannot leave the guide's directory. |
| `examples` | The plugin's first built-in scene | List of built-in scene ids, such as `["json"]`, or `{ id, alt }` objects. Use an object to change the alternative text or to name a scene for your own `capture`. The `id` becomes the file name. |
| `capture` | The plugin's built-in renderer | Async function that returns PNG bytes. Required when the plugin has no built-in renderer. |
| `includeInGuide` | `true` | Set `false` to write images without changing the guide. |
| `timeout` | `30000` | Time limit for each capture, in milliseconds. Starting the built-in renderer has the same limit. |

`capture` receives `{ plugin, theme, example, files, signal }`. `files` holds the final path and text of the theme file, followed by any files needed to load it. They are not on disk yet. Stop work when `signal` aborts. Razorwind then waits up to 5 seconds for `capture` to clean up, and reports it if it is still running. See [Capture theme screenshots](./guides/screenshots.md) for working examples.

Images are written to `<guide directory>/<directory>/<theme>/<example id>.png`. `<theme>` is usually the theme file name without its extension. When several guides share one directory, the guide's file name is added before `<theme>`. Repeat runs replace matching images. Images for removed themes or examples stay until you delete them.

## `definePlugin`

Import it from `@razorwind/core` or `@razorwind/core/plugin`.

Pass a plugin object, or a factory `(options) => plugin`. An optional second argument is merged over the result. The factory form returns a function you call from `plugins`.

## Schema

`schema` from `@razorwind/core/schema` is a Zod object. A spec has optional identity fields, `tokens`, `components`, `icons`, `fonts`, and `guidelines`. `guidelines` defaults to an empty object so older specs still parse. `tokens` is one token tree or a record of trees.

## Utils

Import helpers from `@razorwind/core/utils`.

| Export | Use |
| --- | --- |
| `flattenTokens` | Walk a token tree into path, type, and CSS value rows. |
| `resolveTokenSets` | List theme sets in a token record. |
| `mergeTokenTrees` | Merge two token trees. |
| `toCssVar(path, prefix?)` | Build a custom property name. `toCssVar("color.primary", "ads")` returns `--ads-color-primary`. |
| `formatTokenValue` | Format a token for CSS output. |
| `createDocument` | Build one Power Plant document record. |
| `requestScreenshots` | Ask for screenshots of the themes in a `generate` result. Returns the image directory, or `undefined` when off. |
| `browserScreenshots` | Build a screenshot renderer that runs in headless Chromium. |
| `editorScreenshots` | Build a screenshot renderer that opens the installed VS Code, or an editor based on it. |
| `appScreenshots` | Build a screenshot renderer that opens another installed app on a private display. Linux only. |
| `terminalScreenshots` | Build a screenshot renderer that runs a command in a Ghostty window. Linux only. |
| `withCleanup` | Run work, then its cleanup. A failed cleanup is reported without hiding the first error. |
| `bundlePreview` | Bundle generated modules in memory for a screenshot page. You supply Vite's `build`. |
| `failOnPageError` | Reject as soon as a script on the page throws, instead of waiting for the time limit. |
| `cssVarPrefixFromName` | Derive a prefix from a schema name. |
| `escapeMdx` | Escape text for MDX. |
| `slugifyThemeName`, `themeDisplayName`, `titleCase` | Format theme labels and file names. |

`createDocument` is for plugin authors. Pass the output path, file contents, and `{ name }`.
