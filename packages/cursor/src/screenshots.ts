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

import type { ScreenshotProvider } from "@razorwind/core";
import { editorScreenshots } from "@razorwind/core/utils";

/** Built-in renderer that opens generated themes in a real Cursor window. */
export function cursorScreenshots(executablePath: string): ScreenshotProvider {
  return editorScreenshots({
    plugin: "cursor",
    app: "Cursor",
    executablePath,
    example: "/usr/share/cursor/cursor",
    // A new profile otherwise shows a sign-in screen in front of the editor.
    args: ["--skip-onboarding"],
    load: async () => import("playwright-core")
  });
}
