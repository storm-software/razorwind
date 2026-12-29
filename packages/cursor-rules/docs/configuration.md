---
title: Configure @razorwind/cursor-rules
description: Set the output directory and the file name prefix.
documentType: reference
---

# Configure @razorwind/cursor-rules

### `CursorRulesPluginOptions`

Declared in `cursor-rules/src/types.ts`.

| Option | Required | Type | Description |
| --- | --- | --- | --- |
| `outputPath` | No | `string` | Directory (relative to the execution cwd) the `.mdc` files are written to. Default: ".cursor/rules" |
| `prefix` | No | `string` | File name prefix that keeps generated rules apart from hand-written ones. Defaults to the unscoped schema name, or "design-system". |

### Guideline front matter

| Key | Type | Description |
| --- | --- | --- |
| `globs` | `string` or `string[]` | Attach the rule when a matching file is in context. |
| `alwaysApply` | `boolean` | Include the rule in every session. |
