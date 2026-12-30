---
title: Configure @razorwind/preset
description: Provide mapTheme, plugins, and the shared theme fields.
documentType: reference
---

# Configure @razorwind/preset

### `PresetPluginOptions`

Declared in `preset/src/types.ts`.

| Option | Required | Type | Description |
| --- | --- | --- | --- |
| `plugins` | Yes | `readonly PresetPluginInput[]` | Theme generators to configure from this preset. A direct plugin factory is enough when it only needs `mapTheme`: `plugins: [shiki]`. Wrap factories with presetPlugin to provide additional target-specific options. |
| `mapTheme` | Yes | `GeneratePresetTheme` | Maps extracted DTCG tokens once per generation input. The preset adapts this shared theme to each selected plugin's native theme shape. |

`mapTheme` must return a `PresetTheme` object. Required fields are `name`, `appearance` (`light` or `dark`), and `primary`. Optional roles include `secondary`, `success`, `error`, `warning`, `muted`, `border`, `selection`, `cursor`, and font fields.

Supported plugin names are `chrome`, `cursor`, `ghostty`, `maplibre`, `mermaid`, `notepad-plus-plus`, `sandpack`, `scalar`, `shell-shock`, `shiki`, `storybook`, `thunderbird`, `vivaldi`, `vsce`, `zed`, and `zsh`.

Set `screenshots` per plugin with `presetPlugin(shiki, { screenshots: true })`. Other plugins in the preset are not affected. Every plugin in the preset supports it. `shiki`, `mermaid`, `scalar`, `sandpack`, `maplibre` and `storybook` have a built-in renderer, and take scene ids such as `examples: ["json"]`. `vsce`, `cursor`, `zed`, `ghostty`, `chrome`, `vivaldi` and `thunderbird` have one that needs `screenshots: { executablePath }`. `zsh` has one that needs `screenshots: { terminalPath, ohMyZshPath }`. `shell-shock` has one that needs `screenshots: { terminalPath, projectPath }`. The others need a `capture` function. See [Capture theme screenshots](../../core/docs/guides/screenshots.md).

`@razorwind/cursor-rules` can be listed too. It reads the whole schema, so it needs no adapter and never calls `mapTheme`. Use `presetPlugin(cursorRules, options)` to set its options.
