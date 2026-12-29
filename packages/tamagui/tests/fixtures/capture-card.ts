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
import { resolve } from "node:path";
import { renderReact } from "../../../core/tests/fixtures/render-react";

/** Render a card with the generated config and the theme that `member` names. */
export const captureCard: ScreenshotCapture = async ({ files, theme }) =>
  renderReact({
    root: resolve(import.meta.dirname, "../.."),
    modules: {
      "./generated-config.ts": files[0]!.content,
      "entry.tsx": `
        import { createRoot } from "react-dom/client";
        import { TamaguiProvider, Text, View } from "tamagui";
        import config from "./generated-config.ts";

        createRoot(document.getElementById("root")).render(
          <TamaguiProvider config={config} defaultTheme="${theme.member ?? "light"}">
            <View id="card" backgroundColor="$background" padding="$md" height={240}>
              <Text color="$foreground" fontSize={28}>Harbor</Text>
              <View id="button" backgroundColor="$primary" borderRadius="$md" padding="$md" marginTop="$md">
                <Text color="$background" fontSize={18}>Dock a ship</Text>
              </View>
            </View>
          </TamaguiProvider>
        );`
    },
    verify: async page =>
      page.waitForFunction(() => {
        const button = document.querySelector("#button");
        return (
          button &&
          getComputedStyle(button).backgroundColor !== "rgba(0, 0, 0, 0)"
        );
      })
  });
