<!-- START header -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->


<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://public.storm-cdn.com/razorwind/media/banner-1280x427-dark.gif">
  <source media="(prefers-color-scheme: light)" srcset="https://public.storm-cdn.com/razorwind/media/banner-1280x427-light.gif">
<img src="https://public.storm-cdn.com/razorwind/media/banner-1280x427-dark.gif" width="100%" alt="Razorwind" />
</picture>
</div>
<br />

<div align="center">
<b>
<a href="https://stormsoftware.com" target="_blank">Website</a>  •
<a href="https://github.com/storm-software/razorwind" target="_blank">GitHub</a>  •
<a href="https://discord.gg/MQ6YVzakM5">Discord</a>  •  <a href="https://stormstack.github.io/stormstack/" target="_blank">Docs</a>  •  <a href="https://stormsoftware.com/contact" target="_blank">Contact</a>  •
<a href="https://github.com/storm-software/stack/issues/new?assignees=&labels=bug&template=bug-report.yml&title=Bug Report%3A+">Report a Bug</a>
</b>
</div>
<br />

💨 Razorwind is a unified set of tools that make creating design systems a breeze.

<h3 align="center">💻 Visit <a href="https://stormsoftware.com" target="_blank">stormsoftware.com</a> to stay up to date with this developer</h3>
<br />

[![Commitizen friendly](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg?style=for-the-badge&logo=commitlint&color=1fb2a6)](http://commitizen.github.io/cz-cli/)&nbsp;![semantic-release](https://img.shields.io/badge/%20%20%F0%9F%93%A6%F0%9F%9A%80-semantic--release-e10079.svg?style=for-the-badge&color=1fb2a6)&nbsp;![GitHub Workflow Status (with event)](https://img.shields.io/github/actions/workflow/status/storm-software/razorwind/release.yml?style=for-the-badge&logo=github-actions&color=1fb2a6)

<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->

> [!IMPORTANT] 
> This repository, and the apps, libraries, and tools contained within, is still in it's initial development phase. As a result, bugs and issues are expected with it's usage. When the main development phase completes, a proper release will be performed, the packages will be available through NPM (and other distributions), and this message will be removed. However, in the meantime, please feel free to report any issues you may come across.

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<div align="center">
<b>Be sure to ⭐ this repository on <a href="https://github.com/storm-software/razorwind" target="_blank">GitHub</a> so you can keep up to date on any daily progress!</b>
</div>

<br />

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- END header -->

# Razorwind - Tailwind CSS Plugin

**Razorwind - Tailwind CSS** is a package that can create Tailwind CSS files from design tokens or read a Tailwind CSS file and return the design tokens.

## Quick Features

- Write Tailwind CSS v4 `@theme` files from design tokens.
- Read tokens back from Tailwind files with the extract plugin.
- Prefix compiled utilities with `prefix` (theme declarations stay unprefixed).
- Toggle the Tailwind import with `includeImport` (default `true`).
- Emit ESLint and Stylelint guardrail plugins aligned with theme tokens.

## Installing

Using [pnpm](http://pnpm.io):

```bash
pnpm add -D @razorwind/tailwindcss
```

<details>
  <summary>Using npm</summary>

```bash
npm install -D @razorwind/tailwindcss
```

</details>

<details>
  <summary>Using yarn</summary>

```bash
yarn add -D @razorwind/tailwindcss
```

</details>

## Usage

```ts
import { defineConfig } from "@razorwind/core";
import tailwindcss from "@razorwind/tailwindcss/generate";

export default defineConfig({
  plugins: [tailwindcss()]
});
```

### Options

| Option             | Default          | Description                                                   |
| ------------------ | ---------------- | ------------------------------------------------------------- |
| `cssPath`          | Detected entry   | Output path for the generated Tailwind CSS file               |
| `prefix`           | —                | Prefix applied to compiled utility classes and CSS variables  |
| `includeImport`    | `true`           | Include `@import "tailwindcss";` at the top of the file       |
| `outputReferences` | `true`           | `false` writes resolved values instead of `var(--…)` refs     |
| `fontAssetsUrl` | —                | Absolute HTTP(S) base URL for generated font asset references |
| `installGuide`     | Generated steps  | Override body for the generated `INSTALL.md`                  |
| `screenshots` | `false` | Save a PNG preview and add it to `INSTALL.md`. See [Screenshots](#screenshots) |

### Screenshots

`screenshots: true` draws a card with the generated theme and shows it in `INSTALL.md`. The card uses the `primary`, `brand` or `accent` color, then the first color in the theme. Set `screenshots: { color: "sea" }` to choose another. The image is drawn in headless Chromium, without network access, so web fonts show as a system font. Install the packages and browser once:

```bash
pnpm add -D @tailwindcss/browser playwright-core
pnpm exec playwright-core install --only-shell chromium
```

Razorwind never downloads them for you. Set `capture` to render your own component instead. See [Capture theme screenshots](../core/docs/guides/screenshots.md).

### Theme namespaces

Token groups are written to the [Tailwind v4 namespace](https://tailwindcss.com/docs/theme#theme-variable-namespaces) that drives their utilities, and references to them follow:

| Token group                        | Theme variable    |
| ---------------------------------- | ----------------- |
| `font-size.sm`                     | `--text-sm`       |
| `line-height.sm`                   | `--leading-sm`    |
| `letter-spacing.wide`              | `--tracking-wide` |
| `border-radius.md` (or `radii.md`) | `--radius-md`     |
| `font-family.sans`                 | `--font-sans`     |

camelCase (`fontSize`) and nested (`font.size`) groups map the same way. A font size and a line height with the same name are paired as `--text-sm--line-height`. Composite `typography` tokens become `--font-<name>` plus either `--text-<name>` with its paired properties (when they set a `fontSize`) or standalone `--leading-<name>`, `--tracking-<name>` and `--font-weight-<name>` variables.

### ESLint guardrails

`@razorwind/tailwindcss/eslint` is a second generator that emits an ESLint flat-config plugin aligned with the schema's Tailwind `@theme` tokens. Rules only turn on for token namespaces the schema defines, and their messages suggest the real token utilities.

```ts
import { defineConfig } from "@razorwind/core";
import tailwindcss from "@razorwind/tailwindcss/generate";
import tailwindcssEslint from "@razorwind/tailwindcss/eslint";

export default defineConfig({
  plugins: [tailwindcss(), tailwindcssEslint()]
});
```

```js
// eslint.config.mjs
import guardrails from "./eslint/razorwind-guardrails.mjs";

export default [
  guardrails({
    files: ["src/**/*.{ts,tsx}"],
    severity: { "no-stock-palette": "error" }
  })
];
```

| Rule                    | Default (when enabled) | Flags                                                                  |
| ----------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `no-color-literal`      | `error`                | `bg-[#fff]`, `text-[oklch(…)]`                                         |
| `no-stock-palette`      | `warn`                 | `bg-red-500` unless the schema defines `color.red.500`                 |
| `no-unknown-theme-var`  | `error`                | `bg-(--color-x)` / `[var(--radius-x)]` not defined by the schema       |
| `no-radius-literal`     | `error`                | `rounded-[3px]`                                                        |
| `no-spacing-literal`    | `warn`                 | `p-[13px]`, `-mt-[2rem]`                                               |
| `no-typography-literal` | `warn`                 | `text-[14px]`, `font-[…]`, `leading-[…]`, `tracking-[…]`               |
| `no-shadow-literal`     | `error`                | `shadow-[…]`                                                           |
| `no-dark-pairs`         | `error`                | `dark:bg-primary` when tokens already carry a `dark` theme             |
| `focus-visible`         | `warn`                 | `focus:ring-*` (use `focus-visible:`)                                  |

Class lists are read from `className` / `class` attributes and from `cn`, `clsx`, `cx`, `cva`, `classNames`, `twMerge`, `twJoin` and `tw` (override with the `attributes` / `callees` options).

| Option          | Default                                   | Description                                          |
| --------------- | ----------------------------------------- | ---------------------------------------------------- |
| `eslintPath`    | `"eslint/razorwind-guardrails.mjs"`       | Output path of the generated plugin module           |
| `prefix`        | `"design-system"`                         | Rule namespace in flat config                        |
| `runtimeImport` | `"@razorwind/tailwindcss/eslint-runtime"` | Module the generated file imports rules from         |
| `installGuide`  | Generated                                 | Override body for the generated `INSTALL.md`         |

### Stylelint guardrails

`@razorwind/tailwindcss/stylelint` emits the same guardrails as Stylelint plugins for stylesheets. The class rules read `@apply` preludes, and `no-unknown-theme-var` also reads `var()`, `theme()` and `--theme()` references in declarations and at-rule preludes. Rule ids, messages and default severities match the ESLint guardrails.

```ts
import { defineConfig } from "@razorwind/core";
import tailwindcss from "@razorwind/tailwindcss/generate";
import tailwindcssStylelint from "@razorwind/tailwindcss/stylelint";

export default defineConfig({
  plugins: [tailwindcss(), tailwindcssStylelint()]
});
```

```js
// stylelint.config.mjs
import guardrails from "./stylelint/razorwind-guardrails.mjs";

const { plugins, rules } = guardrails({
  severity: { "no-stock-palette": "error" }
});

export default {
  plugins: [...plugins],
  rules: { ...rules }
};
```

```css
.button {
  @apply bg-primary rounded-lg; /* ok */
  @apply bg-[#ff0000];          /* no-color-literal */
  color: var(--color-brnd);     /* no-unknown-theme-var */
}
```

Pass `files` to scope the rules to globs (they move into an `overrides` entry) and `ignoreFiles` to exempt files. `@razorwind/stylelint` bundles these rules as `tailwind-*` alongside its design-token rules.

| Option           | Default                                      | Description                                  |
| ---------------- | -------------------------------------------- | -------------------------------------------- |
| `stylelintPath`  | `"stylelint/razorwind-guardrails.mjs"`       | Output path of the generated plugin module   |
| `prefix`         | `"design-system"`                            | Rule namespace in `stylelint.config.*`       |
| `runtimeImport`  | `"@razorwind/tailwindcss/stylelint-runtime"` | Module the generated file imports rules from |
| `installGuide`   | Generated                                    | Override body for the generated `INSTALL.md` |

## Development

### Building

Run `nx build tailwindcss` to build the library.

### Running unit tests

Run `nx test tailwindcss` to execute the unit tests via [Vitest](https://vitest.dev/).

<!-- START footer -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->


## Storm Workspaces

Storm workspaces are built using
<a href="https://nx.dev/" target="_blank">Nx</a>, a set of extensible dev tools
for monorepos, which helps you develop like Google, Facebook, and Microsoft.
Building on top of Nx, the Open System provides a set of tools and patterns that
help you scale your monorepo to many teams while keeping the codebase
maintainable.

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

## Roadmap

See the [open issues](https://github.com/storm-software/razorwind/issues) for
a list of proposed features (and known issues).

- [Top Feature Requests](https://github.com/storm-software/razorwind/issues?q=label%3Aenhancement+is%3Aopen+sort%3Areactions-%2B1-desc)
  (Add your votes using the 👍 reaction)
- [Top Bugs](https://github.com/storm-software/razorwind/issues?q=is%3Aissue+is%3Aopen+label%3Abug+sort%3Areactions-%2B1-desc)
  (Add your votes using the 👍 reaction)
- [Newest Bugs](https://github.com/storm-software/razorwind/issues?q=is%3Aopen+is%3Aissue+label%3Abug)

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

## Support

Reach out to the maintainer at one of the following places:

- [Contact](https://stormsoftware.com/contact)
- [GitHub discussions](https://github.com/storm-software/razorwind/discussions)
- <support@stormsoftware.com>

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

## License

This project is licensed under the **Apache License 2.0**. Feel free to edit and
distribute this template as you like.

See [LICENSE](LICENSE) for more information.

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

## Changelog

This project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). Every release, along
with the migration instructions, is documented in the [CHANGELOG](CHANGELOG.md)
file

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

## Contributing

First off, thanks for taking the time to contribute! Contributions are what
makes the open-source community such an amazing place to learn, inspire, and
create. Any contributions you make will benefit everybody else and are **greatly
appreciated**.

Please try to create bug reports that are:

- _Reproducible._ Include steps to reproduce the problem.
- _Specific._ Include as much detail as possible: which version, what
  environment, etc.
- _Unique._ Do not duplicate existing opened issues.
- _Scoped to a Single Bug._ One bug per report.

Please adhere to this project's [code of conduct](.github/CODE_OF_CONDUCT.md).

You can use
[markdownlint-cli](https://github.com/storm-software/razorwind/markdownlint-cli)
to check for common markdown style inconsistency.

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

## Contributors

Thanks goes to these wonderful people
([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->

<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="http://www.sullypat.com/"><img src="https://avatars.githubusercontent.com/u/99053093?v=4?s=100" width="100px;" alt="Patrick Sullivan"/><br /><sub><b>Patrick Sullivan</b></sub></a><br /><a href="#design-sullivanpj" title="Design">🎨</a> <a href="https://github.com/storm-software/razorwind/commits?author=sullivanpj" title="Code">💻</a> <a href="#tool-sullivanpj" title="Tools">🔧</a> <a href="https://github.com/storm-software/razorwind/commits?author=sullivanpj" title="Documentation">📖</a> <a href="https://github.com/storm-software/razorwind/commits?author=sullivanpj" title="Tests">⚠️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://tylerbenning.com/"><img src="https://avatars.githubusercontent.com/u/7265547?v=4?s=100" width="100px;" alt="Tyler Benning"/><br /><sub><b>Tyler Benning</b></sub></a><br /><a href="#design-tbenning" title="Design">🎨</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://stormsoftware.com"><img src="https://avatars.githubusercontent.com/u/149802440?v=4?s=100" width="100px;" alt="Stormie"/><br /><sub><b>Stormie</b></sub></a><br /><a href="#maintenance-stormie-bot" title="Maintenance">🚧</a></td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <td align="center" size="13px" colspan="7">
        <img src="https://raw.githubusercontent.com/all-contributors/all-contributors-cli/1b8533af435da9854653492b1327a23a4dbd0a10/assets/logo-small.svg" alt="All Contributors">
          <a href="https://all-contributors.js.org/docs/en/bot/usage">Add your contributions</a>
        </img>
      </td>
    </tr>
  </tfoot>
</table>

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the
[all-contributors](https://github.com/all-contributors/all-contributors)
specification. Contributions of any kind welcome!

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />

<hr />
<br />

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://public.storm-cdn.com/storm-software/media/banner-1280x320-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="https://public.storm-cdn.com/storm-software/media/banner-1280x320-light.webp">
<img src="https://public.storm-cdn.com/storm-software/media/banner-1280x320-dark.webp" width="100%" alt="Storm Software" />
</picture>
</div>
<br />

<div align="center">
<a href="https://stormsoftware.com" target="_blank">Website</a>  •  <a href="https://stormsoftware.com/contact" target="_blank">Contact</a>  •  <a href="https://linkedin.com/in/patrick-sullivan-865526b0" target="_blank">LinkedIn</a>  •  <a href="https://medium.com/@pat.joseph.sullivan" target="_blank">Medium</a>  •  <a href="https://github.com/storm-software" target="_blank">GitHub</a>  •  <a href="https://keybase.io/sullivanp" target="_blank">OpenPGP Key</a>
</div>

<div align="center">
<b>Fingerprint:</b> 1BD2 7192 7770 2549 F4C9 F238 E6AD C420 DA5C 4C2D
</div>
<br />

Storm Software is an open source software development organization and creator
of Acidic, StormStack and StormCloud.

Our mission is to make software development more accessible. Our ideal future is
one where anyone can create software without years of prior development
experience serving as a barrier to entry. We hope to achieve this via LLMs,
Generative AI, and intuitive, high-level data modeling/programming languages.

Join us on [Discord](https://discord.gg/MQ6YVzakM5) to chat with the team,
receive release notifications, ask questions, and get involved.

If this sounds interesting, and you would like to help us in creating the next
generation of development tools, please reach out on our
[website](https://stormsoftware.com/contact) or join our
[Slack channel](https://join.slack.com/t/storm-software/shared_invite/zt-2gsmk04hs-i6yhK_r6urq0dkZYAwq2pA)!

<br />

<div align="center"><a href="https://stormsoftware.com" target="_blank"><picture><source media="(prefers-color-scheme: dark)" srcset="https://public.storm-cdn.com/storm-software/icons/circle-dark.webp"><source media="(prefers-color-scheme: light)" srcset="https://public.storm-cdn.com/storm-software/icons/circle-light.webp"><img src="https://public.storm-cdn.com/storm-software/icons/circle-dark.webp" width="200px" alt="Storm Software" /></picture></a></div>
<br />
<div align="center"><a href="https://stormsoftware.com" target="_blank"><picture><source media="(prefers-color-scheme: dark)" srcset="https://public.storm-cdn.com/misc/text/visit-us-dark.png"><source media="(prefers-color-scheme: light)" srcset="https://public.storm-cdn.com/misc/text/visit-us-light.png"><img src="https://public.storm-cdn.com/misc/text/visit-us-dark.png" height="90px" alt="Visit us at stormsoftware.com" /></picture></a></div>
<br />

<div align="right">[ <a href="#table-of-contents">Back to top ▲</a> ]</div>
<br />
<br />


<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- END footer -->
