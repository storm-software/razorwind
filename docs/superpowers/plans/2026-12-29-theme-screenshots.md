# Theme screenshots in generated installation guides

**Goal** — A developer enables screenshots on a theme generator, runs normal generation, and opens the resulting INSTALL.md offline. Each example shows the actual generated theme in use. The referenced PNGs are ordinary local files that can be copied or committed with the guide.

## Proposed user experience

Start with Shiki. This example uses an existing mapping function and two built-in scenes.

```ts
shiki({
  mapTheme,
  screenshots: {
    directory: "screenshots",
    examples: [
      { id: "typescript", alt: "TypeScript with comments and strings" },
      { id: "json", alt: "JSON configuration" }
    ]
  }
})
```

For one mapped theme with filename ocean.json, the generated shiki-themes/INSTALL.md keeps its setup instructions and ends with the following section.

```md
## Screenshots

### Ocean

![Ocean — TypeScript with comments and strings](./screenshots/ocean/typescript.png)

![Ocean — JSON configuration](./screenshots/ocean/json.png)
```

- Omitted or false preserves current output and dependencies. True selects one default scene per mapped theme on targets with a built-in renderer. An object selects examples, an optional directory relative to the guide, and an optional custom capture function. Reject empty lists, unknown built-in scenes and unsupported defaults with actionable errors.
- Save one PNG per theme and example by default. Allow `includeInGuide: false` for local files only. When enabled, append one grouped section after the existing guide, including an explicit `installGuide` override. Preserve the override verbatim before that section. Keep theme and example order stable.
- Use the same options via `presetPlugin(shiki, { screenshots: true })`. Each selected plugin controls its own scenes and dependencies.

## Implementation sequence

### 1. Prove the output boundary

- [x] Add a small end-to-end fixture spanning `packages/core/src/lib/generate.ts`, `src/utils/theme-output.ts`, the formatter in `src/index.ts` and `src/lib/write-documents.ts` (all under packages/core). Today's writer joins string chunks and writes UTF-8. Passing PNG bytes through that path would corrupt them.
- [x] Prototype a Razorwind-owned screenshot request on the guide's `meta.data`, alongside existing `appendTheme` metadata. Carry references to the corresponding theme documents using stable plugin-local IDs scoped by run, plugin instance and split pass. Prove these associations and capture callbacks survive merging, path rewriting and formatting. If callbacks are stripped, keep them in an execution-scoped registry and pass only request IDs through metadata. Avoid global state and changes to Power Plant.
- [x] Introduce an async `materializeScreenshots(documents)` step immediately before writing in core's output hook. Resolve requests from surviving guides against final documents, returning updated text documents plus a separate list of `{ path, bytes: Uint8Array }` assets. Export this helper for programmatic consumers who need in-memory results. Direct synchronous `generate*Theme` calls still produce text documents with pending requests and no dangling links. Test the real output hook as well as the helper.

### 2. Share capture and local file handling

- [x] Add `packages/core/src/types/screenshots.ts`, `src/utils/screenshots.ts` and `src/lib/screenshots.ts` with exports through the corresponding barrels. Define the shared options above and a trusted async `capture({ plugin, theme, example, files, signal }) => Promise<Uint8Array>` contract. Supply the mapped theme's identity, including its member key for collections, and read-only finalized artifact paths and contents. Include supporting files needed to load the theme. Avoid rerunning mapTheme or reading stale output from disk.
- [x] Derive paths from the final guide directory and collision-resolved artifact stem or collection member ID. Shiki moves split output into theme subdirectories. For suffix-based guides, namespace images by split ID when guides share a directory. Combined generators such as Storybook must enumerate actual variants once. Skip shared base token sets as core does. Verify all computed destinations against other documents, assets and config runs before writing. Reject ambiguous ownership instead of silently pairing a guide with another run's theme.
- [x] Require safe relative directories and simple example IDs. Reject traversal, absolute paths, escaping symlinks and duplicate normalized destinations. Escape Markdown labels, encode URL path segments and use forward slashes. Use no timestamps or machine paths. Keep screenshots outside extension payloads where possible and check existing packaging scripts and ignore lists.
- [x] Validate PNG format and dimensions. Finish all requested captures before publishing, write assets as bytes via temporary files and rename, then write guides last. Include asset paths in the writer's returned paths. Report plugin, theme, example and remediation on failure. Fail an explicitly requested capture without publishing broken links. Clean temporary resources on failure and leave unrelated files alone. Repeat runs replace matching files and regenerate the section once. Document that obsolete PNGs remain until cleaned.

### 3. Deliver a real Shiki example

- [x] In `packages/shiki/src/{types,generate,index}.ts`, expose the option and register requests from the existing normalized theme metadata after filename de-duplication. Keep `renderInstallMd` responsible for setup prose. Add `src/screenshots.ts` for the default provider.
- [x] Load the emitted JSON into Shiki, highlight fixed local TypeScript or JSON samples, and capture the rendered code panel in headless Chromium using Playwright. Include background, foreground, comments and multiple syntax scopes. Verify the expected theme is active before capture. Use pinned fixtures, fonts, viewport and pixel scale, wait for fonts and rendering, disable animation and block external requests. Reuse a browser per run, isolate scenes, bound capture time and close resources in finally.
- [x] Declare optional renderer dependencies in the package manifest and workspace catalog as needed. Load them only when selected. Document browser provisioning and any missing-dependency errors. No implicit downloads during generation. A custom callback can use an existing local harness without installing the built-in provider.

### 4. Extend coverage across generators and preset

- [x] Apply the shared request helper in each plugin's `packages/<name>/src/types.ts` and `generate.ts`, re-export options from `index.ts` and add a fixture under `tests/generator.test.ts`. Register from actual emitted files, including multi-file themes and shared collections. Cover all 16 adapters in `packages/preset/src/index.ts`. Ship callback support across the table first, then add built-ins where repeatable rendering is available.

| Plugins | Example and evidence of use |
| --- | --- |
| shiki, mermaid | Highlighted code and a rendered diagram using the emitted theme configuration |
| sandpack, scalar, storybook, maplibre | Local component, API reference, story or map loaded with generated styles and offline fixture data |
| vsce, cursor, zed, notepad-plus-plus | Isolated editor profile with the emitted theme selected and a fixed source file open |
| ghostty, zsh, shell-shock | Disposable terminal session using the generated palette, prompt or CLI theme and fixed output |
| chrome, vivaldi, thunderbird | Disposable app profile loading the generated theme with visible application chrome |

- [x] For native targets provide a documented custom capture example that stages supplied files in a temporary profile, activates the theme, verifies selection, captures the app window and tears down the profile. Never capture the user's desktop or change their installed theme. Require a provider when no reliable built-in exists. Label any simulated preview explicitly and keep it outside the native screenshot defaults.
- [x] Verify `packages/preset/src/{types,index}.ts` forwards typed options via `presetPlugin` and retains them through `withOutputPath`. Preserve the shared mapping cache. Update preset docs and tests for mixed enabled and disabled plugins. No new preset adapter is needed for a core utility.
- [x] Follow up with the same hook for theme-bearing outputs outside the preset, starting with Tamagui, Tailwind CSS and shadcn using a rendered component fixture. Keep unrelated lint and documentation guides unchanged. Update package READMEs and the Razorwind theme package skill with the integration pattern.

### 5. Verify before release

- [x] Extend core's `tests/lib/{generate,write-documents}.test.ts` and add screenshot tests with a deterministic PNG provider. Check byte equality on disk, guide-only text formatting, single and multiple scenes, duplicate display names, split and combined outputs, config arrays, custom guide text, local-only mode, path safety, missing providers, timeouts and reruns. Resolve every generated image link from its guide in a temporary directory and again after moving the output tree.
- [x] In Shiki and preset tests, generate two contrasting themes with two scenes each. Expect four decodable images and exactly the matching links per guide. Change one theme color and verify the rendered background and syntax colors change only for that theme. Inspect the rendered Markdown and PNGs. Confirm disabled generation works without browser dependencies and matches existing fixtures byte for byte.
- [x] Run tests through Nx where targets exist. At planning time `devenv shell -- pnpm nx show projects --withTarget test` did not list core, shiki or preset. Use their checked-in Vitest configs for focused checks, repeating for other affected packages. Run real browser proof in a provisioned environment and native smoke tests on supported hosts. Track callback-only support separately from verified built-ins.

```sh
devenv shell -- pnpm exec vitest run --config packages/core/vitest.config.mts
devenv shell -- pnpm exec vitest run --config packages/shiki/vitest.config.mts
devenv shell -- pnpm exec vitest run --config packages/preset/vitest.config.mts
```

**First delivery** includes the core output path, Shiki capture, preset forwarding and the offline four-image proof. **Workspace completion** requires a tested capture path for each listed theme plugin and documentation identifying which targets need a host-provided callback.
