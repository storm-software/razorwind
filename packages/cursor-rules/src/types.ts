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

/** Options for the Razorwind Cursor rules generator. */
export interface CursorRulesPluginOptions {
  /**
   * Directory (relative to the execution cwd) the `.mdc` files are written to.
   *
   * @defaultValue `".cursor/rules"`
   */
  outputPath?: string;

  /**
   * File name prefix that keeps generated rules apart from hand-written ones.
   * Defaults to the unscoped schema name, or `"design-system"`.
   */
  prefix?: string;
}

/** Frontmatter and body of a single Cursor rule. */
export interface CursorRule {
  /** What the rule covers. The agent reads it to decide if the rule applies. */
  description: string;
  /** Attach the rule when a matching file is in context. */
  globs?: string | string[];
  /** Include the rule in every session. */
  alwaysApply?: boolean;
  /** Markdown body of the rule. */
  content: string;
}
