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

import type { Schema, Tokens } from "@razorwind/core/schema";
import { posix } from "node:path";
import { describe, expect, it } from "vitest";
import chrome from "../../chrome/src/index";
import { generatePluginDocuments } from "../../core/src/lib/generate";
import { uniquePlugins } from "../../core/src/lib/resolve-config";
import { materializeScreenshots } from "../../core/src/lib/screenshots";
import type {
  ScreenshotCaptureContext,
  ScreenshotOptions
} from "../../core/src/types/screenshots";
import cursor from "../../cursor/src/index";
import ghostty from "../../ghostty/src/index";
import maplibre from "../../maplibre/src/index";
import mermaid from "../../mermaid/src/index";
import notepadPlusPlus from "../../notepad-plus-plus/src/index";
import sandpack from "../../sandpack/src/index";
import scalar from "../../scalar/src/index";
import shellShock from "../../shell-shock/src/index";
import shiki from "../../shiki/src/index";
import storybook from "../../storybook/src/index";
import thunderbird from "../../thunderbird/src/index";
import vivaldi from "../../vivaldi/src/index";
import vsce from "../../vsce/src/index";
import zed from "../../zed/src/index";
import zsh from "../../zsh/src/index";
import preset, {
  presetPlugin,
  type PresetPlugin,
  type PresetPluginFactory
} from "../src/index";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const color = (bg: string, fg: string) => ({
  color: { bg: { $value: bg }, fg: { $value: fg } }
});
const dark = color("#112233", "#ddeeff");
const light = color("#fefdfc", "#010203");

function mapTheme(tokens: Tokens | Record<string, Tokens>) {
  // Combined plugins pass the whole theme record first.
  const { color } = ("color" in tokens ? tokens : tokens.dark) as typeof dark;
  const background = color.bg.$value;
  const foreground = color.fg.$value;

  return {
    name: "demo",
    displayName: "Demo",
    appearance: background === dark.color.bg.$value ? "dark" : "light",
    primary: { background, foreground },
    secondary: { background: foreground, foreground },
    success: foreground,
    error: foreground,
    warning: foreground,
    muted: foreground,
    border: foreground
  } as const;
}

/** Plugin, its theme file, any supporting files, and the image folder. */
const plugins: Array<
  [PresetPluginFactory, string[], string, Record<string, unknown>?]
> = [
  [chrome, ["chrome-themes/demo/manifest.json"], "demo"],
  [
    cursor,
    ["cursor-extension/themes/demo.json", "cursor-extension/package.json"],
    "demo",
    { name: "demo", publisher: "acme" }
  ],
  [ghostty, ["ghostty-themes/demo"], "demo"],
  [maplibre, ["maplibre-styles/demo.json"], "demo"],
  [mermaid, ["mermaid-themes/demo.json"], "demo"],
  [notepadPlusPlus, ["notepad-plus-plus-themes/demo.xml"], "demo"],
  [sandpack, ["sandpack/themes/demo.json"], "demo"],
  [scalar, ["scalar-themes/demo.css"], "demo"],
  [shellShock, ["shell-shock/demo.theme.json"], "demo"],
  [shiki, ["shiki-themes/demo.json"], "demo"],
  [storybook, ["storybook/tokens/theme.ts"], "default"],
  [thunderbird, ["thunderbird-themes/demo/manifest.json"], "demo"],
  [vivaldi, ["vivaldi-themes/demo/settings.json"], "demo"],
  [
    vsce,
    ["vscode-extension/themes/demo.json", "vscode-extension/package.json"],
    "demo",
    { name: "demo", publisher: "acme" }
  ],
  [
    zed,
    ["zed-extension/themes/demo.json", "zed-extension/extension.toml"],
    "demo",
    {
      id: "demo",
      name: "Demo",
      authors: ["Acme <acme@example.com>"],
      repository: "https://example.com/demo"
    }
  ],
  [zsh, ["zsh-themes/demo.zsh-theme"], "demo"]
];

async function capture(
  factory: PresetPluginFactory,
  options: Record<string, unknown> | undefined,
  tokens: Schema["tokens"],
  examples: ScreenshotOptions["examples"] = [{ id: "app", alt: "App" }]
) {
  const captures: ScreenshotCaptureContext[] = [];
  const entry: PresetPlugin = presetPlugin(factory as never, {
    ...options,
    screenshots: {
      examples,
      capture: async (context: ScreenshotCaptureContext) => {
        captures.push(context);
        return PNG;
      }
    }
  });
  const pending = await generatePluginDocuments(
    { components: {}, icons: {}, fonts: {}, tokens } as Schema,
    {
      cwd: "/repo",
      plugins: uniquePlugins([preset({ plugins: [entry], mapTheme })])
    } as never
  );

  return { captures, ...(await materializeScreenshots(pending, "/repo")) };
}

type Output = Awaited<ReturnType<typeof capture>>;
const text = (documents: Output["documents"], path: string) =>
  (documents[path]?.chunks ?? []).map(chunk => chunk.content).join("");

/** Image paths each guide links to, resolved from the guide. */
function linksByGuide({ documents }: Output): Array<[string, string[]]> {
  return Object.keys(documents)
    .filter(path => posix.basename(path).startsWith("INSTALL"))
    .map(guide => [
      guide,
      [...text(documents, guide).matchAll(/\]\((\.\/[^)]+\.png)\)/g)].map(
        ([, link]) => posix.join(posix.dirname(guide), decodeURI(link!))
      )
    ]);
}

describe("screenshots across preset plugins", () => {
  it("covers every preset adapter", () => {
    expect(plugins).toHaveLength(16);
  });

  it.each(plugins.map(row => [row[1][0]!.split("/")[0]!, ...row] as const))(
    "%s captures its generated theme file",
    async (_name, factory, files, folder, options) => {
      const output = await capture(factory, options, dark);
      const [[guide, links]] = linksByGuide(output) as [[string, string[]]];

      expect(output.captures).toHaveLength(1);
      expect(output.captures[0]!.files).toEqual(
        files.map(path => ({ path, content: text(output.documents, path) }))
      );
      expect(output.captures[0]!.files[0]!.content).not.toBe("");
      expect(links).toEqual([
        `${posix.dirname(guide)}/screenshots/${folder}/app.png`
      ]);
      expect(output.assets.map(asset => asset.path)).toEqual(links);
    }
  );

  it.each(plugins.map(row => [row[1][0]!.split("/")[0]!, ...row] as const))(
    "%s pairs each split theme with its own images",
    async (name, factory, _files, _folder, options) => {
      const output = await capture(factory, options, { dark, light });
      const guides = linksByGuide(output);
      const links = guides.flatMap(([, paths]) => paths);

      expect(output.captures).toHaveLength(2);
      expect(output.assets.map(asset => asset.path).sort()).toEqual(
        [...links].sort()
      );
      expect(new Set(links).size).toBe(2);

      const [first, second] = output.captures.map(context => context.files[0]!);
      if (name === "storybook") {
        // One file holds both themes, so the member tells them apart.
        expect(guides).toHaveLength(1);
        expect(output.captures.map(({ theme }) => theme.member)).toEqual([
          "dark",
          "light"
        ]);
        return;
      }

      expect(guides).toHaveLength(2);
      expect(first!.content).not.toBe(second!.content);
      for (const [index, theme] of ["dark", "light"].entries()) {
        const { files } = output.captures[index]!;
        for (const file of files) {
          expect(file.path).toContain(theme);
          expect(file.content).toBe(text(output.documents, file.path));
        }
        const [guide, paths] = guides.find(([path]) => path.includes(theme))!;
        expect(paths).toEqual([output.assets[index]!.path]);
        expect(posix.dirname(guide)).toBe(
          paths[0]!.slice(0, paths[0]!.indexOf("/screenshots/"))
        );
      }
    }
  );

  it("passes scene ids through to a plugin with built-in scenes", async () => {
    const { captures } = await capture(shiki, undefined, dark, ["json"]);

    expect(captures.map(({ example }) => example)).toEqual([
      { id: "json", alt: "JSON configuration" }
    ]);
  });

  it("explains that a plugin without a renderer needs capture", async () => {
    const plugin = preset({
      plugins: [presetPlugin(zsh, { screenshots: true })],
      mapTheme
    });
    await expect(async () =>
      plugin.plugins![0]!.generate!({ tokens: dark } as never, {} as never)
    ).rejects.toThrow(
      /@razorwind\/zsh has no built-in screenshot renderer. Set screenshots.capture/
    );
  });

  it.each([
    ["vscode-extension", vsce],
    ["cursor-extension", cursor]
  ])("keeps images out of the packaged %s", async (name, factory) => {
    const generate = async (screenshots: unknown) => {
      const [plugin] = uniquePlugins([
        preset({
          plugins: [
            presetPlugin(
              factory as never,
              {
                name: "demo",
                publisher: "acme",
                screenshots
              } as never
            )
          ],
          mapTheme
        })
      ]);
      const documents = await plugin!.generate!(
        { tokens: dark } as never,
        {} as never
      );
      return text(documents, `${name}/.vscodeignore`);
    };
    const disabled = await generate(false);

    expect(disabled).not.toContain(".png");
    expect(
      await generate({
        directory: "./docs/shots/",
        examples: [{ id: "app", alt: "App" }],
        capture: async () => PNG
      })
    ).toBe(`${disabled}docs/shots/**/*.png\n`);
  });
});
