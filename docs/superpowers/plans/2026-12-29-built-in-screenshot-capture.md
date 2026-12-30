# Built-in screenshot capture for theme plugins

Follow-up to [theme screenshots](./2026-12-29-theme-screenshots.md) and the [capture guide](../../../packages/core/docs/guides/screenshots.md).

## What a user should have to write

Today 19 generators call `requestScreenshots`. Three supply a provider. Give the other 16 a standard scene so users can show their generated theme without writing a renderer. Start with the six web targets. For installed apps, require explicit selection of the host and let Razorwind handle staging, activation, verification, capture and cleanup. Keep the full callback for custom scenes and unsupported hosts.

Proposed options below show only the screenshot portion of each plugin's configuration. Existing mapping and package options still apply.

```ts
// Use the standard card and its built-in alt text.
tailwindcss({ screenshots: true })

// Select an existing scene without copying its alt text.
shiki({ mapTheme, screenshots: { examples: ["json"] } })

// Render a registry component with the project's actual CSS.
shadcn({ screenshots: { component: "button", css: themeCss } })

// Use a real editor in a disposable profile.
vsce({
  name: "acme-theme", publisher: "acme", mapTheme,
  screenshots: { executablePath: process.env.VSCODE_PATH, timeout: 60_000 }
})
```

Measure progress by counting plugins that produce a verified image without user capture code. Track one-flag, configuration-only and callback-only support separately. Installing optional dependencies or providing a local executable is still necessary. Never silently substitute a simulated native image.

## 1. Extend the existing provider path

- [x] In `packages/core/src/{types,utils}/screenshots.ts`, accept scene IDs alongside existing `{ id, alt }` inputs. Normalize IDs from provider metadata into full examples before validation. Preserve first-scene defaults, order, explicit alt text, case-insensitive duplicate rejection and arbitrary custom examples with alt text. Unknown IDs need a list of valid choices. Keep the resolved callback context unchanged.
- [ ] In each plugin's `src/{types,index,generate,screenshots}.ts`, expose only its relevant options, export its types and pass a provider to the existing request. Use a factory for configured providers, creating one instance per configuration, never per theme. Skip all dependency and host checks when disabled or overridden by `capture`. Keep synchronous generation free of side effects. Validate missing required inputs before launching anything.
- [ ] Continue using the final in-memory `files`, `theme.member` and scoped document references. Keep naming, PNG validation, collision detection, guide insertion and writes in core. No second output path. Keep `includeInGuide: false`, split passes, shared files and custom guides working.
- [x] In `packages/core/src/lib/screenshots.ts`, address the timeout gap. Currently `provider.open()` runs before the capture timer and cleanup failures are swallowed. Bound startup and capture, pass cancellation into startup compatibly, close late arrivals and await bounded resource cleanup before returning. Surface teardown failures without masking an earlier capture error. Test abort during startup, render and close, partial setup, repeated calls and session reuse.
- [ ] Keep renderer imports lazy and optional in plugin manifests. Pin test dependencies via the workspace catalog and update the lockfile. Test packed consumers with and without peers. Report the exact missing dependency, browser, executable or display and the remedy. No automatic installation, downloads or unrelated project config loading.

## 2. Ship the browser providers in small batches

Reuse `browserScreenshots` from core. Keep its shared Chromium session, isolated offline contexts, reduced motion and fixed pixel scale. Extract the virtual module bundling from `packages/core/tests/fixtures/render-react.ts` into a reusable helper with the bundler supplied by the plugin. Render on the provider's page. Resolve dependencies from the installed consumer, disable project build config and include local fonts and assets. Wait for fonts and a theme-specific assertion before taking a PNG. Close the context immediately on abort.

| Order | Plugin and default scene | Implementation and proof |
| --- | --- | --- |
| 1 | `tailwindcss` · `card` | Promote `tests/fixtures/capture-card.ts`. Compile emitted CSS with the local browser compiler. Pick a generated color token, allow an explicit token override and check the computed card color against that token. Test a renamed token and no usable color. |
| 2 | `tamagui` · `card` | Promote its card fixture. Bundle the emitted config with a small provider, stack and text entry. Select the requested member or default and assert resolved surface and text colors for both light and dark. |
| 3 | `shadcn` · `button` | Replace the fixture's fixed blue CSS with supplied CSS text. The current registry alone carries no guarantee of a palette. Start with the button contract, embedded source or a trusted project-relative file confined to the project root. Support a named compatible component. Report missing source, imports or CSS explicitly. Prove changing CSS changes the button. |
| 4 | `sandpack` · `editor` | Load the first theme JSON into the provider and mount the offline code editor with fixed TypeScript. Ignore optional usage files. Verify background and a highlighted token. Do not start a remote preview. |
| 5 | `maplibre` · `map` | Render the style JSON at a fixed camera with local GeoJSON matching the style's source IDs. Supply the local worker for v6. Test background-only and layered styles, wait for idle and check a visible layer and sampled color. Diagnose missing WebGL, sprites, glyphs or unsupported external sources. Never replace themed paint with fixture colors. |
| 6 | `storybook` · `manager` | Build a minimal local story with the emitted `theme.ts` in the manager. Handle single default exports and records keyed by member. Serve built assets through intercepted local requests in the offline context. Check sidebar branding and selected story. Cache by finalized input within the session and test a missing theme export. |

- [ ] ~~Deliver Tailwind first from generation through a linked PNG. Then migrate Tamagui and shadcn tests to exercise production providers. Keep one user callback regression. Follow with Sandpack, MapLibre and Storybook independently.~~ (done) Treat CSS or component source supplied by users as trusted project inputs and document execution.
- [ ] Keep the existing providers as regression controls. Exercise `shiki` `typescript` and `json` with scoped colors, `mermaid` `flowchart` and `sequence` with themed nodes and notes, and `scalar` `reference`, `light` and `dark` with active UI variables. Cover short IDs, overridden alt text and cancellation on all three.

## 3. Build real app capture around isolated sessions

First prove VS Code using the guide's example. Extract shared staging and cleanup only as a second target needs them. Put reusable primitives in `packages/core/src/utils/` and keep app-specific launch and verification in the owning plugin. Start with Linux under a private X11 display and a separate Windows runner for Notepad++. Publish support per tested host and version.

- [ ] Create a unique temporary home, config, working directory and profile per shot. Stage only expected files with validated relative paths. Use synthetic code, mail and shell data. Launch the configured binary with argument arrays, a minimal environment and no inherited credentials, personal profile or connection to an existing instance.
- [ ] Match the window to the launched process. Use the application page for Electron content or a window-specific OS capture backend for native decorations. A [Playwright page screenshot](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/screenshotter.ts) covers page content and misses browser tabs and toolbars. Fail on ambiguous windows, onboarding, unverified activation or missing isolation. Never capture the entire desktop.
- [ ] On success, error or abort, stop owned processes and descendants, close display resources and remove the temporary tree. Prove real settings are untouched with sentinel files. Until a host passes, keep its callback path and expose tested staging or launch helpers so callers can supply only the missing host step.

| Order | Plugin and scene | Razorwind responsibility and release check |
| --- | --- | --- |
| 1 (done, Linux) | `vsce` · `editor` | Match the emitted theme to its extension manifest, launch the real Electron executable with isolated user and extension directories, open sample TypeScript and compare the workbench background with emitted JSON. |
| 2 (done, Linux) | `cursor` · `editor` | Reuse extension staging. Prove the editor is visible in a fresh profile. Detect sign-in overlays and fail with guidance. Never borrow a signed-in profile. |
| 3 (done, Linux) | `zed` · `editor` | Stage the theme family and extension metadata as needed. Select the exact member in isolated settings. Check the sample and matching editor surface. |
| 4 (done, Linux) | `ghostty` · `palette` | Install the emitted theme in a temporary config and run a fixed ANSI swatch command. Compare background and multiple palette pixels. |
| 5 (done, Linux) | `zsh` · `prompt` | Reuse the isolated terminal with a supplied Oh My Zsh installation, temporary ZDOTDIR and ZSH_CUSTOM, generated prompt and deterministic directory. Verify prompt markers and color output. Run only trusted shell themes. |
| 6 (done, Linux) | `shell-shock` · `help` | Prove a local fixture CLI consumes the emitted theme JSON through the supported runtime. Render fixed help in a terminal and verify themed ANSI output and visible colors. Keep callback support if runtime injection cannot be demonstrated. |
| 7 (done, Linux) | `chrome` · `toolbar` | Load the generated manifest folder in Chrome for Testing. Check active theme and visible frame and toolbar colors on a local page. |
| 8 (done, Linux) | `vivaldi` · `toolbar` | Seed only temporary Preferences with the generated theme, select its ID and disable scheduling. Verify selection persists and toolbar pixels match. |
| 9 (done, Linux) | `thunderbird` · `mail` | Package the generated manifest as a temporary XPI, install via Marionette and show an offline sample mailbox. Confirm active add-on and themed header. |
| 10 | `notepad-plus-plus` · `editor` | Prove a disposable Windows portable instance loads the emitted XML style and sample file. Verify selected style and syntax colors before enabling the provider. |

Cursor onboarding is a known risk. Shell Shock and Notepad++ lack real-app evidence in the guide. Run feasibility checks for those three during the VS Code pilot before committing to host coverage.

## 4. Integrate and verify each batch

- [ ] Check `packages/preset/src/{types,index}.ts` and extend `packages/preset/tests/screenshots.test.ts` for typed options through `presetPlugin`, output path rewriting, mixed providers, callbacks and disabled targets. Preserve the mapping cache and extension PNG exclusions. Replace the Zsh missing-provider expectation when it gains a provider. Keep a synthetic missing-provider test in core. The three standalone component plugins stay outside the 16 mapped adapters.
- [ ] For each plugin add `tests/screenshots.test.ts`. Generate contrasting inputs, decode PNGs, check dimensions and targeted pixels, change one theme and verify the other stays unchanged. Exercise each scene and invalid setup. For shared files verify member selection. Test failure leaves no new output, sessions or profiles. Run real captures on provisioned hosts and record versions and reviewed PNGs separately from mocked lifecycle tests.
- [ ] Exercise the output hook, relocate the generated tree and resolve every guide link offline. Compare disabled output byte for byte. Prove custom captures still work with no optional provider packages installed.
- [ ] Update `packages/core/docs/guides/screenshots.md`, `packages/core/docs/api-reference.md`, plugin and preset READMEs and the theme package skill. Lead with the shortest working configuration per target, prerequisites, scene IDs, tested platforms and fallback. Keep detailed callbacks in an advanced section.

Nx currently lists no test targets for these packages. Recheck before implementation and prefer Nx where available. Otherwise run the checked-in Vitest configs for core, preset and each affected target. For the first delivery run the following checks.

```sh
devenv shell -- pnpm nx show projects --withTarget test --json
devenv shell -- pnpm exec vitest run --config packages/core/vitest.config.mts
devenv shell -- pnpm exec vitest run --config packages/tailwindcss/vitest.config.mts
devenv shell -- pnpm exec vitest run --config packages/preset/vitest.config.mts
```

The first release should let a user delete the guide's Tailwind capture function, enable screenshots and get a correctly themed card in INSTALL.md. Count a target as built in only after its documented configuration passes a real capture without a callback.
