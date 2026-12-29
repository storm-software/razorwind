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

import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findThemeEntry } from "../src/utils/editor-screenshots";

describe("editor screenshots", () => {
  it("matches the theme file to the manifest", () => {
    const manifest = (path: string) => ({
      path: "out/package.json",
      content: JSON.stringify({
        contributes: { themes: [{ label: "Day", path }] }
      })
    });
    const file = { path: "out/themes/day.json", content: "{}" };

    expect(findThemeEntry(file, manifest("./themes/day.json"))).toEqual({
      label: "Day",
      path: join("themes", "day.json")
    });
    expect(() => findThemeEntry(file, manifest("./themes/night.json"))).toThrow(
      /does not list/
    );
    expect(() => findThemeEntry(file, manifest("../../day.json"))).toThrow(
      /outside the extension/
    );
  });
});
