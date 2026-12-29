---
title: Fix @razorwind/shiki failures
description: Call the plugin with the required options.
documentType: recipe
---

# Fix @razorwind/shiki failures

The generate hook throws `@razorwind/shiki requires options: { mapTheme }` when the required options are missing.

## Screenshots

No files are written when a capture fails. The error names the plugin, theme, and example.

- `The built-in renderer needs optional packages`: run `pnpm add -D shiki playwright-core @fontsource/jetbrains-mono`.
- `Headless Chromium did not start`: run `pnpm exec playwright-core install --only-shell chromium`. Run it again after you update `playwright-core`.
- `did not apply its background`: return a plain color for `bg` or `colors["editor.background"]` instead of a CSS variable.
