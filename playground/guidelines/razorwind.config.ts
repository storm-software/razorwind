/* -------------------------------------------------------------------

                    🗲 Storm Software - Razorwind

 This code was released as part of the Razorwind project. Razorwind
 is maintained by Storm Software under the Apache-2.0 license, and is
 free for commercial and private use. For more information, please visit
 our licensing page at https://stormsoftware.com/licenses/projects/razorwind.

 Website:                  https://stormsoftware.com
 Repository:               https://github.com/storm-software/razorwind
 Documentation:            https://docs.stormsoftware.com/projects/razorwind
 Contact:                  https://stormsoftware.com/contact

 SPDX-License-Identifier:  Apache-2.0

 ------------------------------------------------------------------- */

import { defineConfig } from "@razorwind/core";
import designMd from "@razorwind/design-md/generate";
import docgen from "@razorwind/docgen/generate";
import llms from "@razorwind/llms/generate";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const generated = join(root, "generated");

export default defineConfig({
  name: "razorwind-guidelines-playground",
  title: "Razorwind Guidelines Playground",
  description: "Markdown guidelines used to exercise Razorwind generators.",
  tokensPath: join(root, "../tokens/tokens.json"),
  guidelinesPath: join(root, "guidelines"),
  plugins: [
    docgen({ outputPath: join(generated, "docs") }),
    llms({ outputPath: join(generated, "llms") }),
    designMd({ outputPath: join(generated, "DESIGN.md") })
  ]
});
