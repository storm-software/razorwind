---
title: Capture theme screenshots
description: Turn on built-in theme screenshots, or write a capture function for plugins without one.
audience: Plugin user
perspective: consumer
documentType: how-to
---

# Capture theme screenshots

Set `screenshots` on a theme plugin to save PNG previews and show them in its `INSTALL.md`.

| Plugins                                                                 | What you need                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `shiki`, `mermaid`, `scalar`, `tailwindcss`, `tamagui`, `sandpack`, `maplibre`, `storybook` | `screenshots: true`. The renderer is built in. |
| `shadcn` | `screenshots: { css }` with the text of your theme's CSS. The renderer is built in. |
| `vsce`, `cursor` | `screenshots: { executablePath }` with the path of your VS Code or Cursor program. The renderer is built in. |
| `zed` | `screenshots: { executablePath }` with the path of your `zed-editor` program. The renderer is built in, for Linux only. |
| `notepad-plus-plus` | A `capture` function that opens the editor with a temporary profile       |
| `ghostty` | `screenshots: { executablePath }` with the path of your Ghostty program. The renderer is built in, for Linux only. |
| `zsh` | `screenshots: { terminalPath, ohMyZshPath }` with the paths of your Ghostty program and Oh My Zsh folder. The renderer is built in, for Linux only. |
| `shell-shock` | `screenshots: { terminalPath, projectPath }` with the paths of your Ghostty program and a folder where Shell Shock is installed. The renderer is built in, for Linux only. |
| `chrome` | `screenshots: { executablePath }` with the path of your Chrome for Testing program. The renderer is built in, for Linux only. |
| `vivaldi` | `screenshots: { executablePath }` with the path of your Vivaldi program. The renderer is built in, for Linux only. |
| `thunderbird` | `screenshots: { executablePath }` with the path of your Thunderbird program. The renderer is built in, for Linux only. |

The groups that need a `capture` function depend on an app installed on your computer. See [ScreenshotOptions](../api-reference.md#screenshotoptions) for every field that `capture` receives.

## Use a built-in renderer

Install the plugin's optional packages and the browser once. For Tailwind CSS:

```bash
pnpm add -D playwright-core @tailwindcss/browser
pnpm exec playwright-core install --only-shell chromium
```

Then turn screenshots on:

```ts
tailwindcss({ screenshots: true });
```

To pick other scenes, list their ids:

```ts
shiki({ mapTheme, screenshots: { examples: ["json"] } });
```

| Plugin | Scenes, default first | Optional packages besides `playwright-core` |
| --- | --- | --- |
| `shiki` | `typescript`, `json` | `shiki`, `@fontsource/jetbrains-mono` |
| `mermaid` | `flowchart`, `sequence` | `mermaid` |
| `scalar` | `reference`, `light`, `dark` | `@scalar/api-reference` |
| `tailwindcss` | `card` | `@tailwindcss/browser` |
| `tamagui` | `card` | `vite`, `react`, `react-dom`, and the Tamagui packages your config imports |
| `shadcn` | `button`, or the name of your `component` | `@tailwindcss/browser`, `vite`, `react`, `react-dom` |
| `sandpack` | `editor` | `@codesandbox/sandpack-react`, `vite`, `react`, `react-dom` |
| `maplibre` | `map` | `maplibre-gl` 5 or later |
| `storybook` | `manager` | `storybook` 9 or later |
| `vsce` | `editor` | None, but needs VS Code, and Xvfb on Linux |
| `cursor` | `editor` | None, but needs Cursor, and Xvfb on Linux |
| `zed` | `editor` | None, but needs Zed, Xvfb and a software Vulkan driver on Linux |
| `ghostty` | `palette` | None, but needs Ghostty, Xvfb and software OpenGL on Linux |
| `zsh` | `prompt` | None, but needs Zsh, Oh My Zsh, Git, and everything `ghostty` needs |
| `shell-shock` | `help` | None, but needs an installed Shell Shock and everything `ghostty` needs |
| `chrome` | `toolbar` | None, but needs Chrome for Testing and Xvfb on Linux |
| `vivaldi` | `toolbar` | None, but needs Vivaldi and Xvfb on Linux |
| `thunderbird` | `mail` | None, but needs Thunderbird and Xvfb on Linux |

The Tailwind card uses `--color-primary`, `--color-brand` or `--color-accent`, then the first color in the theme. Set `screenshots: { color: "sea" }` to choose another. Images are drawn without network access, so Google Fonts and other web fonts show as a system font.

For shadcn, pass the CSS that holds your theme, because the registry has no colors. Set `component` to show something other than `button`:

```ts
import { readFile } from "node:fs/promises";

shadcn({
  screenshots: {
    component: "badge",
    css: await readFile("src/globals.css", "utf8")
  }
});
```

- The component must work with only text inside it.
- Its source must be in your project. `@/` imports resolve from `src/`, then from the project root.
- The CSS can import `tailwindcss` only. Other imports, such as `tw-animate-css`, and Tailwind plugins stop the capture with an error.

The MapLibre map replaces the data in each GeoJSON source with sample shapes at a fixed position. Remote tiles and sprites stop the capture with an error, and labels use a local font. Write a `capture` function to show a style that needs them.

The Storybook image shows the sidebar and toolbar around a sample story, not your own stories. A logo from a URL is replaced by the title.

The `tamagui` and `shadcn` renderers run your config and component source in the browser, using the packages installed in your project. Only turn them on for code you trust. Your Vite, PostCSS and `.env` files are not loaded.

## Capture VS Code and Cursor

`vsce` opens your theme in the VS Code installed on your computer, with a temporary profile. Your settings, extensions and open windows are not used or changed. Install `playwright-core`, then set the path of the program:

```ts
vsce({
  name: "acme-theme",
  publisher: "acme",
  mapTheme,
  screenshots: {
    executablePath: "/usr/share/code/code",
    timeout: 60_000
  }
});
```

- Use the program itself. The `code` command is a script and stops the capture with an error.
- On Linux, install Xvfb, for example with `sudo apt install xvfb`. The window opens on a private display, so you will not see it. On macOS and Windows the window appears briefly. Only Linux has been tested.
- Each theme takes a few seconds, or longer on a busy computer.

`cursor` works the same way with the path of your Cursor program, such as `/usr/share/cursor/cursor`. The differences are:

- You do not need to sign in. The renderer skips Cursor's sign-in screen, and stops with an error if something still covers the editor.
- Cursor's agent panel is part of the image.
- Some Linux packages, such as the Arch Linux one, start Cursor with a separate Electron program and have only a script to point at. Use the official download, or a `capture` function.

## Capture Zed

`zed` opens your theme in the Zed installed on your computer. It only works on Linux. The window opens on a private display with a temporary home folder, so your own Zed is not used or changed.

```ts
zed({
  id: "acme-theme",
  mapTheme,
  screenshots: {
    executablePath: "/home/me/.local/zed.app/libexec/zed-editor",
    timeout: 60_000
  }
});
```

- Use the `zed-editor` program. The `zed` command only starts it, and stops the capture with an error.
- Install Xvfb and a software Vulkan driver, for example with `sudo apt install xvfb mesa-vulkan-drivers`. Your graphics card cannot draw on the private display. If the driver is not in a standard folder, as with Nix, set `VK_DRIVER_FILES` to its `lvp_icd` JSON file.
- `editor.background` must be a solid color. The renderer looks for it to check that Zed uses your theme.

## Capture Ghostty

`ghostty` shows the 16 ANSI colors of your theme in the Ghostty installed on your computer. It only works on Linux. As with Zed, the window opens on a private display with a temporary home folder, so your own Ghostty is not used or changed.

```ts
ghostty({
  mapTheme,
  screenshots: { executablePath: "/usr/bin/ghostty" }
});
```

- Install Xvfb and Mesa's software OpenGL, for example with `sudo apt install xvfb libgl1-mesa-dri`. If Mesa is not in a standard folder, as with Nix, set `__EGL_VENDOR_LIBRARY_FILENAMES` to its `50_mesa.json` file.
- The theme needs a `background` in the form `#0d1b2a`. The renderer looks for it to check that Ghostty uses your theme.
- The image uses its own font size, window padding and an opaque background, even if your theme sets them.

## Capture Zsh

`zsh` runs a few commands in a real Zsh session, so the image shows your prompt after a success, in a changed Git repository and after an error. The session opens in Ghostty, so set up [Ghostty](#capture-ghostty) first.

```ts
zsh({
  mapTheme,
  screenshots: {
    terminalPath: "/usr/bin/ghostty",
    ohMyZshPath: "/home/me/.oh-my-zsh"
  }
});
```

- The session uses a temporary home folder and repository. Your Oh My Zsh folder is only read, and your `.zshrc` is not used.
- `%n`, `%m` and `%M` show sample names, so your login and computer name stay out of the image. Other ways to print them are not replaced, such as `whoami` in `extra`.
- The terminal always has a dark background, because a Zsh theme does not set one. For a light terminal, use a `capture` function.
- The theme runs as shell code, so only capture themes you trust.

## Capture Shell Shock

`shell-shock` builds a small command-line app with your theme file and captures its help. The app opens in Ghostty, so set up [Ghostty](#capture-ghostty) first.

The build needs an installed Shell Shock. Version 0.17.39 also needs packages that it does not install itself, so create a folder with this `package.json` and run `npm install --ignore-scripts` in it:

```json
{
  "private": true,
  "dependencies": {
    "@babel/core": "8.1.9",
    "@babel/plugin-syntax-typescript": "8.1.5",
    "@babel/plugin-transform-json-modules": "8.0.1",
    "@shell-shock/core": "0.17.39",
    "@shell-shock/preset-cli": "0.9.51",
    "typescript": "6.0.3"
  }
}
```

Then set `projectPath` to the full path of that folder:

```ts
shellShock({
  mapTheme,
  screenshots: {
    terminalPath: "/usr/bin/ghostty",
    projectPath: "/home/me/shell-shock-preview"
  }
});
```

- The app is built in a temporary folder. Nothing in your own Shell Shock project is changed.
- Each theme takes about 30 seconds, so the default `timeout` is 3 minutes here.
- The terminal always has a dark background, because a Shell Shock theme does not set one.
- Help has no tables or dividers, so the image does not show those colors.

## Capture Chrome

`chrome` opens your theme in a real browser window with two tabs, bookmarks and the new tab page. It only works on Linux. The window opens on a private display with a temporary profile and no network access, so your own Chrome is not used or changed.

The regular Google Chrome cannot load a theme at startup. Install Chrome for Testing, which Playwright can download:

```bash
pnpm exec playwright-core install chromium
```

Then set `executablePath` to its program. Playwright prints the folder it used:

```ts
chrome({
  mapTheme,
  screenshots: {
    executablePath:
      "/home/me/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome"
  }
});
```

- Install Xvfb, for example with `sudo apt install xvfb`.
- The theme needs a `frame` or `toolbar` color. The renderer looks for it to check that Chrome uses your theme.
- Themes with `images` need a `capture` function, because you add those files yourself after generating.
- Incognito and inactive window colors are not shown.

## Capture Vivaldi

`vivaldi` opens your theme in the Vivaldi installed on your computer, with two tabs, bookmarks and the start page. It only works on Linux. As with Chrome, the window opens on a private display with a temporary profile and no network access, so your own Vivaldi is not used or changed. It can stay open.

```ts
vivaldi({
  mapTheme,
  screenshots: { executablePath: "/opt/vivaldi/vivaldi-bin" }
});
```

- Use the `vivaldi-bin` program. The `vivaldi` command is a script and stops the capture with an error.
- Install Xvfb, for example with `sudo apt install xvfb`.
- `colorBg` must be a solid color in the form `#0d1b2a`. The renderer looks for it to check that Vivaldi uses your theme.
- Themes with a `backgroundImage` need a `capture` function, because you add that file yourself after generating.

## Capture Thunderbird

`thunderbird` opens your theme in the Thunderbird installed on your computer, with a sample inbox. It only works on Linux. The window opens offline on a private display with a temporary profile, so your own Thunderbird and mail are not used or changed.

```ts
thunderbird({
  mapTheme,
  screenshots: { executablePath: "/usr/lib/thunderbird/thunderbird" }
});
```

- Use the program itself. The `thunderbird` command is a script on some systems, which stops the capture with an error.
- Install Xvfb, for example with `sudo apt install xvfb`.
- The theme needs a `frame` or `toolbar` color. The renderer looks for it to check that Thunderbird uses your theme.
- The theme is installed with Marionette, Thunderbird's remote control. It listens on a random local port until the picture is taken.

## Render a web component

Write a `capture` function to show your own component, or to use a plugin without a built-in renderer. This example renders a card with the CSS from `@razorwind/tailwindcss`. Install the packages and browser first:

```bash
pnpm add -D playwright-core @tailwindcss/browser
pnpm exec playwright-core install --only-shell chromium
```

```ts
// capture-card.ts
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
```

```ts
tailwindcss({
  screenshots: {
    examples: [{ id: "card", alt: "Card on the primary color" }],
    capture: captureCard
  }
});
```

Other web targets need the same steps: load the text in `files`, because the generated files are not on disk yet, then check that the theme is active before you capture. When one file holds several themes, `theme.member` says which one to show.

| Plugin | How to render it |
| --- | --- |
| `sandpack` | Pass the JSON to `SandpackProvider` and render `SandpackCodeEditor`, which works offline. |
| `maplibre` | Pass the JSON as `style`. MapLibre 6 also needs `setWorkerUrl`. |
| `storybook` | Set the theme in `.storybook/manager.js`, run `storybook build`, and open the result from a local server. |

## Capture a native app

`vsce` has a built-in renderer, so you only need this example for your own scene, or as a starting point for another app. It opens VS Code with a temporary profile, so your settings and installed theme stay as they are. It uses `playwright-core` and the VS Code installed on your computer.

```ts
// capture-vscode.ts
import type { ScreenshotCapture } from "@razorwind/core";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { _electron } from "playwright-core";

export const captureVsCode: ScreenshotCapture = async ({ files, signal }) => {
  const [themeFile, manifestFile] = files;
  const manifest = JSON.parse(manifestFile!.content);
  const fileName = basename(themeFile!.path);
  const { label } = manifest.contributes.themes.find(
    (entry: { path: string }) => basename(entry.path) === fileName
  );
  const background = JSON.parse(themeFile!.content).colors["editor.background"];

  const root = await mkdtemp(join(tmpdir(), "theme-preview-"));
  const extension = join(root, "extensions", "theme");
  const user = join(root, "user");
  const sample = join(root, "work", "sample.ts");
  let app: Awaited<ReturnType<typeof _electron.launch>> | undefined;
  const stop = () => app?.process().kill();
  signal.addEventListener("abort", stop);

  try {
    // 1. Put the generated files in a temporary profile.
    await mkdir(join(extension, "themes"), { recursive: true });
    await mkdir(join(user, "User"), { recursive: true });
    await mkdir(join(root, "work"));
    await writeFile(join(extension, "package.json"), manifestFile!.content);
    await writeFile(join(extension, "themes", fileName), themeFile!.content);
    await writeFile(sample, "// Sample\nexport const answer: number = 42;\n");

    // 2. Select the theme in that profile only.
    await writeFile(
      join(user, "User", "settings.json"),
      JSON.stringify({
        "workbench.colorTheme": label,
        "window.autoDetectColorScheme": false,
        "workbench.startupEditor": "none",
        "workbench.secondarySideBar.defaultVisibility": "hidden",
        "security.workspace.trust.enabled": false,
        "telemetry.telemetryLevel": "off",
        "update.mode": "none"
      })
    );
    app = await _electron.launch({
      executablePath: process.env.VSCODE_PATH,
      // VS Code also keeps its list of recent files in the home folder.
      env: { ...process.env, HOME: root, USERPROFILE: root } as Record<
        string,
        string
      >,
      args: [
        `--user-data-dir=${user}`,
        `--extensions-dir=${join(root, "extensions")}`,
        "--skip-welcome",
        "--skip-release-notes",
        // Without this, VS Code ignores xvfb-run on a Wayland desktop.
        ...(process.platform === "linux" ? ["--ozone-platform=x11"] : []),
        join(root, "work"),
        sample
      ]
    });

    // 3. Wait until the editor shows the theme's own background.
    const page = await app.firstWindow();
    await page.waitForSelector(".monaco-editor .view-line");
    await page.waitForFunction(expected => {
      const workbench = document.querySelector(".monaco-workbench")!;
      return (
        getComputedStyle(workbench)
          .getPropertyValue("--vscode-editor-background")
          .toLowerCase() === expected.toLowerCase()
      );
    }, background as string);

    // 4. Capture this window, not the desktop.
    return await page.screenshot({ animations: "disabled" });
  } finally {
    // 5. Close the app and remove the profile.
    signal.removeEventListener("abort", stop);
    await app?.close().catch(() => undefined);
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
};
```

```ts
vsce({
  name: "acme-theme",
  publisher: "acme",
  mapTheme,
  screenshots: {
    examples: [{ id: "editor", alt: "TypeScript file in the editor" }],
    capture: captureVsCode,
    timeout: 60_000
  }
});
```

Set `VSCODE_PATH` to the VS Code program itself, such as `/usr/share/code/code` on Linux. The `code` command is a script and does not work here. On Linux, run Razorwind under `xvfb-run -a -s "-screen 0 1280x800x24"` to keep the window off your screen.

Other apps need the same five steps: put the files in a temporary profile, select the theme, check that it is active, capture only that window, and clean up. If you draw a mock-up instead of opening the real app, say so in `alt`.

| Plugin | How to select the theme in a temporary profile |
| --- | --- |
| `zed` on macOS or Windows | Copy the theme to the `themes` folder in Zed's settings folder and set `theme` in `settings.json`. |
| `ghostty` on macOS | Copy the theme to `$XDG_CONFIG_HOME/ghostty/themes` and set `theme` to its file name in the config. |
| `zsh` on macOS | Install Oh My Zsh. Point `ZDOTDIR` and `ZSH_CUSTOM` at temporary folders and set `ZSH_THEME`. |
| `chrome` on macOS or Windows | Start Chrome for Testing with `--user-data-dir` and `--load-extension=<theme folder>`. |
| `vivaldi` on macOS or Windows | In the profile's `Preferences`, add the theme to `vivaldi.themes.user`, set `vivaldi.themes.current` to its `id`, and set `vivaldi.theme.schedule.enabled` to `0`. |
| `thunderbird` on macOS or Windows | Zip the theme folder's contents as an `.xpi` and install it with the Marionette command `Addon:Install`. |

## What has been tested

| Status | Plugins |
| --- | --- |
| Built-in renderer, covered by tests | `shiki`, `mermaid`, `scalar`, `tailwindcss`, `tamagui`, `shadcn`, `sandpack`, `maplibre`, `storybook` |
| Built-in renderer, tested with VS Code Insiders 1.152 on Linux | `vsce` |
| Built-in renderer, tested with Cursor 3.27 and 3.36 on Linux | `cursor` |
| Built-in renderer, tested with Zed 1.32 on Linux | `zed` |
| Built-in renderer, tested with Ghostty 1.4 on Linux | `ghostty` |
| Built-in renderer, tested with Ghostty 1.4 and Oh My Zsh from December 2026 on Linux | `zsh` |
| Built-in renderer, tested with Ghostty 1.4 and Shell Shock 0.17.39 on Linux | `shell-shock` |
| Built-in renderer, tested with Chrome for Testing 161 on Linux | `chrome` |
| Built-in renderer, tested with Vivaldi 8.3 on Linux | `vivaldi` |
| Built-in renderer, tested with Thunderbird 162 on Linux | `thunderbird` |
| `capture` example, covered by tests | `tailwindcss` |
| `capture` only, not yet checked in the real app | `notepad-plus-plus` |
