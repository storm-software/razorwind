---
title: @razorwind/cursor-rules API
description: Call the default plugin or generateCursorRules.
documentType: reference
---

# @razorwind/cursor-rules API

The default export is the plugin. Its name is `cursor-rules`, and it runs once for all themes. `generateCursorRules(spec, options, cwd)` builds the documents. `renderRule(rule)` serializes one `CursorRule` as `.mdc` text.

Color variants of a listed theme, such as `darkHighContrast` next to `dark`, are left out of the token rules. Tokens with `skipDocs: true` are left out too.

`generateCursorRules` throws when two rules resolve to the same file name.
