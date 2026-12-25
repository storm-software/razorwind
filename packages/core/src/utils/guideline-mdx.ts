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
 * The component that generated MDX pages show the `Prefer` / `Avoid` content of
 * `mdx` guidelines in.
 *
 * It receives `theme="success"` for `Prefer` and `theme="danger"` for `Avoid`,
 * and `padding={0}` when the content is a single `<img />`.
 */
export interface GuidelinePreview {
  /**
   * The JSX name of the component.
   *
   * @example "DesignGuideline.Preview"
   */
  component: string;

  /**
   * The statement that imports the component.
   *
   * @example
   * ```ts
   * 'import { DesignGuideline } from "@acme/design-guideline";'
   * ```
   */
  import: string;
}

/**
 * Render {@link renderGuidelineBody} for an MDX page. JSX in `mdx` guidelines is
 * kept, while plain markdown is escaped so that it compiles as MDX.
 *
 * @param guideline - The guideline to render.
 * @param level - The level of the heading the body is rendered under.
 * @param preview - The component to show `Prefer` / `Avoid` content in.
 */
export function renderGuidelineMdxBody(
  guideline: Guideline,
  level: number,
  preview?: GuidelinePreview
): string {
  if (guideline.format !== "mdx") {
    return escapeMdx(renderGuidelineBody(guideline, level));
  }
  if (!preview) {
    return renderGuidelineBody(guideline, level);
  }

  return renderGuidelineBody(guideline, level, (content, { label }) => {
    const theme = label === "Prefer" ? "success" : "danger";
    const padding = /^<img\b[^>]*\/>$/.test(content) ? " padding={0}" : "";

    // The blank lines let markdown content be parsed as markdown.
    return `<${preview.component} theme="${theme}"${padding}>\n\n${content}\n\n</${preview.component}>`;
  });
}

/**
 * Render the import / export statements of an `mdx` guideline for the page at
 * `pagePath`. The loader stores relative imports as `file:` URLs, which are
 * made relative to the page here.
 *
 * @param guideline - The guideline to render the statements of.
 * @param pagePath - The absolute path of the generated page.
 * @param preview - The component `Prefer` / `Avoid` content is shown in. Its
 *   import is added when the guideline has such content.
 */
export function renderGuidelineImports(
  guideline: Guideline,
  pagePath: string,
  preview?: GuidelinePreview
): string {
  if (guideline.format !== "mdx") {
    return "";
  }

  const statements = guideline.imports ? [guideline.imports] : [];
  const previewImport = preview?.import.trim().replace(/;$/, "");
  if (
    previewImport &&
    // A guideline can import the component for its own content.
    !guideline.imports?.includes(previewImport) &&
    [guideline.content].flat().some(part => typeof part !== "string")
  ) {
    statements.push(`${previewImport};`);
  }

  return statements
    .join("\n")
    .replaceAll(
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
