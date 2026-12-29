---
title: Configure @razorwind/vivaldi
description: Pass mapTheme and any required package fields.
documentType: reference
---

# Configure @razorwind/vivaldi

Paths are relative to the Razorwind execution directory.

`includeTypes` limits helper rows passed into the mapper. It does not filter the token tree `mapTheme` receives.

### `VivaldiPluginOptions`

Declared in `vivaldi/src/types.ts`.

| Option | Required | Type | Description |
| --- | --- | --- | --- |
| `outputPath` | No | `string` | Directory (relative to the execution cwd) for generated theme folders. Default: "vivaldi-themes" |
| `mapTheme` | Yes | `GenerateVivaldiTheme` | Map extracted tokens to Vivaldi `settings.json` document(s). Required — without a mapping there is nothing to emit. |
| `includeTypes` | No | `TokenType[]` | Restrict flattened helper tokens to these DTCG `$type` values. Does not filter what mapTheme receives. |
| `installGuide` | No | `string` | Override body for generated `INSTALL.md`. When omitted, Vivaldi install steps are generated from contributed themes. |
| `screenshots` | No | `boolean \| ScreenshotOptions` | Save PNG previews of each theme and show them in `INSTALL.md`. Needs a `capture` function. See [Capture theme screenshots](../../core/docs/guides/screenshots.md). Default: `false` |
