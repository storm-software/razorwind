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

import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { Guideline } from "../schema/guidelines";
import { escapeMdx } from "./escape-mdx";
import { renderGuidelineBody } from "./group-guidelines";

/**
 * Render {@link renderGuidelineBody} for an MDX page. JSX in `mdx` guidelines is
 * kept, while plain markdown is escaped so that it compiles as MDX.
 */
export function renderGuidelineMdxBody(
  guideline: Guideline,
  level: number
): string {
  const body = renderGuidelineBody(guideline, level);

  return guideline.format === "mdx" ? body : escapeMdx(body);
}

/**
 * Render the import / export statements of an `mdx` guideline for the page at
 * `pagePath`. The loader stores relative imports as `file:` URLs, which are
 * made relative to the page here.
 *
 * @param guideline - The guideline to render the statements of.
 * @param pagePath - The absolute path of the generated page.
 */
export function renderGuidelineImports(
  guideline: Guideline,
  pagePath: string
): string {
  if (guideline.format !== "mdx" || !guideline.imports) {
    return "";
  }

  return guideline.imports.replaceAll(
    /(["'])(file:\/\/[^"'\n]+)\1/g,
    (_, quote: string, url: string) => {
      const path = relative(dirname(pagePath), fileURLToPath(url)).replaceAll(
        "\\",
        "/"
      );

      return `${quote}${path.startsWith(".") ? path : `./${path}`}${quote}`;
    }
  );
}
