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

// The callback passed to `page.evaluate` runs in the browser.
/// <reference lib="dom" />

import { browserScreenshots } from "@razorwind/core/utils";
import type mermaid from "mermaid";
import type { MermaidConfig } from "mermaid";
import { createRequire } from "node:module";

const DIAGRAMS: Record<string, string> = {
  flowchart: `flowchart LR
  A[Draft] --> B{Reviewed?}
  B -->|Yes| C[Publish]
  B -->|No| D[Revise]
  D --> A
  subgraph Release
    C --> E[(Archive)]
  end`,
  sequence: `sequenceDiagram
  participant App
  participant API
  App->>API: Request theme
  Note over API: Read tokens
  API-->>App: Theme file
  App->>App: Apply colors`
};

/** Draws sample diagrams with the generated config in headless Chromium. */
export const mermaidScreenshots = browserScreenshots({
  scenes: [
    { id: "flowchart", alt: "Flowchart with a decision and a group" },
    { id: "sequence", alt: "Sequence diagram with a note" }
  ],
  packages: ["mermaid", "playwright-core"],
  viewport: { width: 1000, height: 800 },
  load: async () => {
    const script = createRequire(import.meta.url).resolve(
      "mermaid/dist/mermaid.min.js"
    );
    const { chromium } = await import("playwright-core");

    return { chromium, script };
  },
  render: async (page, { example, files, theme }, { script }) => {
    const config = JSON.parse(files[0]!.content) as MermaidConfig;

    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
body { margin: 0; }
main { display: inline-block; padding: 24px; }
</style><main></main>`);
    await page.addScriptTag({ path: script });

    const themed = await page.evaluate(
      async ({ config, diagram }) => {
        const api = (globalThis as unknown as { mermaid: typeof mermaid })
          .mermaid;
        const draw = async (options: MermaidConfig) => {
          api.initialize({ ...options, startOnLoad: false });
          return (await api.render("diagram", diagram)).svg;
        };
        const plain = await draw({ theme: "base" });
        const svg = await draw(config);

        // Mermaid leaves the page background to the site that embeds it.
        const { background } = (config.themeVariables ?? {}) as {
          background?: string;
        };
        const main = document.querySelector("main")!;
        main.style.background = background ?? "white";
        main.innerHTML = svg;
        const { width, height } = main.querySelector("svg")!.viewBox.baseVal;
        main.querySelector("svg")!.style.width = `${width}px`;
        main.querySelector("svg")!.style.height = `${height}px`;
        await document.fonts.ready;

        return svg !== plain;
      },
      { config, diagram: DIAGRAMS[example.id]! }
    );
    if (!themed) {
      throw new Error(
        `Theme "${theme.displayName}" did not change the diagram. Check its themeVariables.`
      );
    }

    return page.locator("main").screenshot({ animations: "disabled" });
  }
});
