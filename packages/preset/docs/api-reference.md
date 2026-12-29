---
title: @razorwind/preset API
description: Call preset, presetPlugin, and the map adapters.
documentType: reference
---

# @razorwind/preset API

The default export throws `@razorwind/preset requires options.mapTheme` or `@razorwind/preset requires at least one plugin` when those are missing.

`presetPlugin(factory, options)` stores options other than `mapTheme`. The preset injects `mapTheme`.

`mapChromeTheme`, `mapCursorTheme`, `mapGhosttyTheme`, `mapMapLibreTheme`, `mapMermaidTheme`, `mapNotepadPlusPlusTheme`, `mapSandpackTheme`, `mapScalarTheme`, `mapShellShockTheme`, `mapShikiTheme`, `mapStorybookTheme`, `mapThunderbirdTheme`, `mapVivaldiTheme`, `mapVsceTheme`, `mapZedTheme`, and `mapZshTheme` convert a `PresetTheme` into that plugin's theme value.

Each composed plugin has `withOutputPath(outputPath)`, which recreates it with another output directory. `@razorwind/shell-shock/plugin` uses it to add a `codegen <plugin>` command for each plugin in the preset.

Each selected plugin must define `generate`. The preset throws when it does not. A plugin without an adapter that calls `mapTheme` throws `@razorwind/preset has no adapter for "<name>"`.
