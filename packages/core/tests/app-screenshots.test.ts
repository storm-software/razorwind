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

import { inflateSync } from "node:zlib";
import { expect, it } from "vitest";
import { encodePng, readFrame } from "../src/utils/app-screenshots";

it("turns an X Window Dump into a PNG", () => {
  const colors = [0x0d1b2a, 0xffb703, 0x123456, 0xffffff];
  const header = Buffer.alloc(104 + 12);
  for (const [index, value] of [
    [0, 104],
    [4, 2],
    [5, 2],
    [11, 32],
    [12, 8],
    [19, 1]
  ] as const) {
    header.writeUInt32BE(value, index * 4);
  }
  const body = Buffer.alloc(16);
  // Xvfb leaves the unused fourth byte undefined.
  for (const [index, color] of colors.entries()) {
    body.writeUInt32LE((0xff000000 | color) >>> 0, index * 4);
  }

  const frame = readFrame(Buffer.concat([header, body]));
  expect([...frame.pixels]).toEqual(colors);

  const png = Buffer.from(encodePng(frame, 0));
  const data = png.indexOf("IDAT");
  const length = png.readUInt32BE(data - 4);
  expect(
    inflateSync(png.subarray(data + 4, data + 4 + length)).toString("hex")
  ).toBe("000d1b2affb70300123456ffffff");
});
