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

import type { ScreenshotCapture } from "@razorwind/core";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { renderReact } from "../../../core/tests/fixtures/render-react";

const tailwind = createRequire(import.meta.url).resolve("@tailwindcss/browser");

interface RegistryItem {
  name: string;
  files: Array<{ path: string; content?: string }>;
}

/** Render the registry's `button` source with a Tailwind theme. */
export const captureButton: ScreenshotCapture = async ({ files }) => {
  const { items } = JSON.parse(files[0]!.content) as { items: RegistryItem[] };
  const file = items.find(item => item.name === "button")!.files[0]!;

  return renderReact({
    root: resolve(import.meta.dirname, "../.."),
    modules: {
      // The registry only embeds sources that are not on disk.
      "./button.tsx": file.content ?? (await readFile(file.path, "utf8")),
      "entry.tsx": `
        import { createRoot } from "react-dom/client";
        import { Button } from "./button.tsx";

        createRoot(document.getElementById("root")).render(
          <div className="p-6"><Button>Dock a ship</Button></div>
        );`
    },
    head: `<style type="text/tailwindcss">
      @import "tailwindcss";
      @theme { --color-primary: #0066cc; --color-primary-foreground: #ffffff; }
    </style>`,
    scripts: [tailwind],
    verify: async page =>
      page.waitForFunction(() => {
        const button = document.querySelector("button");
        return (
          button &&
          getComputedStyle(button).backgroundColor === "rgb(0, 102, 204)"
        );
      })
  });
};
