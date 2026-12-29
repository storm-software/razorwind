---
title: Write Cursor rules
description: Register the plugin and scope a guideline.
documentType: tutorial
---

# Write Cursor rules

```ts
import { defineConfig } from "@razorwind/core";
import cursorRules from "@razorwind/cursor-rules";

export default defineConfig({
  name: "acme",
  tokensPath: "tokens.json",
  guidelinesPath: "docs/guidelines",
  plugins: [cursorRules()]
});
```

The agent reads the `description` of each rule to decide whether it applies. To attach a guideline to matching files instead, set `globs` in its front matter:

```md
---
globs: "src/forms/**"
---

# Forms

Label every field.
```

Set `alwaysApply: true` to include a guideline in every session.
