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

/// <reference lib="dom" />

import type { Browser } from "playwright-core";

/** Decode a PNG, and list its top-left color and every color in it. */
export async function cardColors(
  browser: Browser,
  bytes: Uint8Array
): Promise<{ corner: string; colors: string[] }> {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async base64 => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const colors = new Set<string>();
      for (let index = 0; index < data.length; index += 4) {
        colors.add(
          `#${[...data.slice(index, index + 3)].map(value => value.toString(16).padStart(2, "0")).join("")}`
        );
      }

      return { corner: [...colors][0]!, colors: [...colors] };
    }, Buffer.from(bytes).toString("base64"));
  } finally {
    await page.close();
  }
}
