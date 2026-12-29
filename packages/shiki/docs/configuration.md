---
title: Configure @razorwind/shiki
description: Pass mapTheme and any required package fields.
documentType: reference
---

# Configure @razorwind/shiki

Paths are relative to the Razorwind execution directory.

`includeTypes` limits helper rows passed into the mapper. It does not filter the token tree `mapTheme` receives.

### `ShikiPluginOptions`

Declared in `shiki/src/types.ts`.

| Option | Required | Type | Description |
| --- | --- | --- | --- |
| `outputPath` | No | `string` | Directory (relative to the execution cwd) for generated theme JSON files. Default: "shiki-themes" |
| `fileName` | No | `string \| ((theme: ShikiTheme, spec: Schema) => string)` | File name for each generated theme JSON document. Pass a string for a fixed name (e.g. `"theme.json"` when `splitThemes` already writes each theme to its own folder), or a function to derive it per theme. Default: "<slugified theme name>.json" |
| `mapTheme` | Yes | `GenerateShikiTheme` | Map extracted tokens to Shiki theme JSON document(s). Required — without a mapping there is nothing to emit. |
| `includeTypes` | No | `TokenType[]` | Restrict flattened helper tokens to these DTCG `$type` values. Does not filter what mapTheme receives. |
| `installGuide` | No | `string` | Override body for generated `INSTALL.md`. When omitted, Shiki load-theme steps are generated from contributed themes. |
| `screenshots` | No | `boolean \| ScreenshotOptions` | Save PNG previews of each theme and show them in `INSTALL.md`. Default: `false` |

## Screenshots

```ts
shiki({
  mapTheme,
  screenshots: {
    directory: "screenshots",
    examples: [
      { id: "typescript", alt: "TypeScript with comments and strings" },
      { id: "json", alt: "JSON configuration" }
    ]
  }
});
```

`screenshots: true` captures the `typescript` scene for every mapped theme. The built-in scenes are `typescript` and `json`. For a theme file named `ocean.json`, the images are `screenshots/ocean/typescript.png` and `screenshots/ocean/json.png`, next to `INSTALL.md`.

The built-in renderer loads the generated JSON into Shiki and captures it in headless Chromium, without network access. Install its packages and browser once:

```bash
pnpm add -D shiki playwright-core @fontsource/jetbrains-mono
pnpm exec playwright-core install --only-shell chromium
```

Razorwind never downloads them for you. The theme background must be a color that works outside your app, so a CSS variable is rejected.

Set `capture` to use your own renderer instead. None of these packages are needed then, and `examples` can use any id. See [ScreenshotOptions](../../core/docs/api-reference.md#screenshotoptions) for every field.
