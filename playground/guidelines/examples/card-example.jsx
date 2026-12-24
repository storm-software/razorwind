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

/** A card with configurable spacing, used by `guidelines/components/cards.mdx`. */
export function CardExample({ gap, children }) {
  return (
    <div
      style={{
        display: "grid",
        gap,
        padding: gap,
        border: "1px solid currentColor",
        borderRadius: 8
      }}>
      {children}
    </div>
  );
}
