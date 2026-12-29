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

import type { Plugin } from "@razorwind/core/plugin";
import { definePlugin } from "@razorwind/core/plugin";
import type { Schema, Tokens } from "@razorwind/core/schema";
import {
  mapChromeTheme,
  mapCursorTheme,
  mapGhosttyTheme,
  mapMapLibreTheme,
  mapMermaidTheme,
  mapNotepadPlusPlusTheme,
  mapSandpackTheme,
  mapScalarTheme,
  mapShellShockTheme,
  mapShikiTheme,
  mapStorybookTheme,
  mapThunderbirdTheme,
  mapVivaldiTheme,
  mapVsceTheme,
  mapZedTheme,
  mapZshTheme
} from "./map";
import type {
  GeneratePresetTheme,
  PresetPlugin,
  PresetPluginFactory,
  PresetPluginInput,
  PresetPluginOptions,
  PresetTheme,
  ThemeColor
} from "./types";

export {
  mapChromeTheme,
  mapCursorTheme,
  mapGhosttyTheme,
  mapMapLibreTheme,
  mapMermaidTheme,
  mapNotepadPlusPlusTheme,
  mapSandpackTheme,
  mapScalarTheme,
  mapShellShockTheme,
  mapShikiTheme,
  mapStorybookTheme,
  mapThunderbirdTheme,
  mapVivaldiTheme,
  mapVsceTheme,
  mapZedTheme,
  mapZshTheme
} from "./map";

export type {
  GeneratePresetTheme,
  PresetPlugin,
  PresetPluginFactory,
  PresetPluginInput,
  PresetPluginOptions,
  PresetTheme,
  ThemeColor
};

/**
 * Attach non-`mapTheme` options to a plugin selected by {@link preset}.
 *
 * Plugins that read the schema instead of a theme, such as
 * `@razorwind/cursor-rules`, ignore the shared `mapTheme`.
 */
export function presetPlugin<TOptions extends object>(
  factory: (options?: TOptions) => Plugin,
  options?: Omit<TOptions, "mapTheme">
): PresetPlugin {
  return {
    factory,
    options
  };
}

function isPresetPlugin(value: PresetPluginInput): value is PresetPlugin {
  return typeof value !== "function";
}

function assertOptions(
  options: PresetPluginOptions | undefined
): asserts options is PresetPluginOptions {
  if (!options?.mapTheme) {
    throw new Error("@razorwind/preset requires options.mapTheme");
  }
  if (!options.plugins?.length) {
    throw new Error("@razorwind/preset requires at least one plugin");
  }
}

function getMappedTheme(
  mapTheme: GeneratePresetTheme,
  cache: WeakMap<object, PresetTheme>,
  tokens: Tokens | Record<string, Tokens>
): PresetTheme {
  const cached = cache.get(tokens);
  if (cached) {
    return cached;
  }

  const mappedTheme = mapTheme(tokens);
  if (
    !mappedTheme ||
    typeof mappedTheme !== "object" ||
    Array.isArray(mappedTheme)
  ) {
    throw new TypeError(
      "@razorwind/preset mapTheme() must return a theme record"
    );
  }

  cache.set(tokens, mappedTheme);
  return mappedTheme;
}

function mapPluginTheme(pluginName: string, theme: PresetTheme): unknown {
  switch (pluginName) {
    case "chrome":
      return mapChromeTheme(theme);
    case "cursor":
      return mapCursorTheme(theme);
    case "ghostty":
      return mapGhosttyTheme(theme);
    case "maplibre":
      return mapMapLibreTheme(theme);
    case "mermaid":
      return mapMermaidTheme(theme);
    case "notepad-plus-plus":
      return mapNotepadPlusPlusTheme(theme);
    case "sandpack":
      return mapSandpackTheme(theme);
    case "scalar":
      return mapScalarTheme(theme);
    case "shell-shock":
      return mapShellShockTheme(theme);
    case "shiki":
      return mapShikiTheme(theme);
    case "storybook":
      return mapStorybookTheme(theme);
    case "thunderbird":
      return mapThunderbirdTheme(theme);
    case "vivaldi":
      return mapVivaldiTheme(theme);
    case "vsce":
      return mapVsceTheme(theme);
    case "zed":
      return mapZedTheme(theme);
    case "zsh":
      return mapZshTheme(theme);
    default:
      throw new Error(`@razorwind/preset has no adapter for "${pluginName}"`);
  }
}

function createPlugins(options: PresetPluginOptions): Plugin[] {
  const cache = new WeakMap<object, PresetTheme>();
  // Some plugins call `mapTheme` with the whole spec instead of its tokens.
  // Remember each spec, so the shared `mapTheme` always receives tokens.
  const specs = new WeakSet<object>();

  const createPlugin = (entry: PresetPlugin, outputPath?: string): Plugin => {
    let plugin: Plugin;

    // eslint-disable-next-line prefer-const
    plugin = (
      entry.factory as unknown as (
        pluginOptions: Record<string, unknown>
      ) => Plugin
    )({
      ...entry.options,
      ...(outputPath === undefined ? {} : { outputPath }),
      mapTheme: (input: Schema | Tokens | Record<string, Tokens>) => {
        const mappedTheme = getMappedTheme(
          options.mapTheme,
          cache,
          specs.has(input) ? (input as Schema).tokens : (input as Tokens)
        );

        return mapPluginTheme(plugin.name, mappedTheme);
      }
    });

    const { generate } = plugin;
    if (!generate) {
      throw new TypeError(
        `@razorwind/preset plugin "${plugin.name}" must define generate()`
      );
    }

    return {
      ...plugin,
      generate: (spec, config): ReturnType<typeof generate> => {
        specs.add(spec);
        return generate(spec, config);
      },
      withOutputPath: path => createPlugin(entry, path)
    };
  };

  return options.plugins.map(input =>
    createPlugin(isPresetPlugin(input) ? input : { factory: input })
  );
}

/**
 * Compose Razorwind theme generators around one shared token mapping.
 *
 * The preset expands into the selected plugins during config resolution, so
 * their native multi-theme behavior and generated artifacts stay unchanged.
 */
export default definePlugin((options?: PresetPluginOptions) => {
  assertOptions(options);

  return {
    name: "preset",
    plugins: createPlugins(options)
  };
});
