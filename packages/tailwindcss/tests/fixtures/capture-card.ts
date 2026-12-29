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
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const tailwind = createRequire(import.meta.url).resolve("@tailwindcss/browser");

export const captureCard: ScreenshotCapture = async ({ files }) => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      deviceScaleFactor: 2,
      viewport: { width: 480, height: 240 }
    });
    await page.setContent(`<!doctype html>
      <style type="text/tailwindcss">${files[0]!.content}</style>
      <article class="m-6 rounded-lg bg-primary p-6 text-white">
        <h1 class="text-xl font-bold">Harbor</h1>
        <p>Three ships are docked.</p>
      </article>`);
    await page.addScriptTag({ path: tailwind });

    // Fail instead of saving an unstyled card.
    await page.waitForFunction(() => {
      const card = document.querySelector("article")!;
      return getComputedStyle(card).backgroundColor !== "rgba(0, 0, 0, 0)";
    });
    return await page.screenshot({ animations: "disabled" });
  } finally {
    await browser.close();
  }
};
