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

import { z } from "zod";

export const guidelineContentSchema = z
  .string()
  .describe("The markdown or MDX content of the guideline.");

export type GuidelineContent = z.infer<typeof guidelineContentSchema>;

export const guidelineSetItemSchema = z.object({
  label: z.string().describe("The label of the guideline set item."),
  description: z
    .string()
    .optional()
    .describe("The description of the guideline set item."),
  content: z
    .union([
      z
        .any()
        .describe(
          "The markdown content, MDX content (including JSX components), or other data showcasing the guideline set item."
        ),
      z
        .url()
        .describe(
          "The URL to an image, video, or other media showcasing the guideline set item."
        )
    ])
    .describe("Displayable content that showcases the guideline set item.")
});

export type GuidelineSetItem = z.infer<typeof guidelineSetItemSchema>;

export const guidelineSetSchema = z.object({
  prefer: guidelineSetItemSchema
    .extend({
      label: z
        .literal("Prefer")
        .describe("The label of the guideline set item.")
    })
    .describe("The actions, designs, or decisions to be preferred."),
  avoid: guidelineSetItemSchema
    .extend({
      label: z.literal("Avoid").describe("The label of the guideline set item.")
    })
    .describe("The actions, designs, or decisions to be avoided.")
});

export type GuidelineSet = z.infer<typeof guidelineSetSchema>;

export const guidelineSchema = z.object({
  title: z
    .string()
    .describe(
      "The display name of the guideline - if not provided, the key of the record will be converted to title-case."
    ),
  version: z.string().optional().describe("The version of the guideline."),
  description: z
    .string()
    .optional()
    .describe("The description of the guideline."),
  data: z
    .record(z.string(), z.any())
    .optional()
    .describe("Additional data for the guideline."),
  related: z
    .array(z.string())
    .optional()
    .describe("The related items to the guideline."),
  format: z
    .enum(["md", "mdx"])
    .optional()
    .describe(
      'The syntax of the guideline text - when "mdx", the content can contain JSX components. Default: "md".'
    ),
  imports: z
    .string()
    .optional()
    .describe(
      "The MDX import / export statements that provide the JSX components used in the content."
    ),
  content: guidelineContentSchema
    .or(guidelineSetSchema)
    .or(z.array(guidelineContentSchema.or(guidelineSetSchema)))
    .describe("The content of the guideline.")
});

export type Guideline = z.infer<typeof guidelineSchema>;

export interface Guidelines {
  [key: string]: Guideline | Guidelines;
}

export const guidelinesSchema: z.ZodType<Guidelines> = z
  .lazy(() => z.record(z.string(), guidelineSchema.or(guidelinesSchema)))
  .describe(
    "A record of guidelines, that should be followed by the development team, designers, AI agents, and any other stakeholders. Each key maps to either a guideline or a nested set of guidelines."
  );
