import { createStep } from "@mastra/core/workflows"
import z from "zod"
import { writerAgent } from "../../trending-research-report/agent"

type VisualMoodboardInput = {
  topic: string
  projectType?: string
  industry?: string
}

export const iterativeDesignStep = createStep({
  id: "iterative-design",
  inputSchema: z.object({
    researchSummary: z.string(),
    outputLanguage: z.enum(["Spanish", "English"]),
    images: z.array(
      z.object({
        id: z.string(),
        url: z.string(),
        description: z.string(),
        source: z.string(),
      })
    ),
    colors: z.array(z.string()),
    paletteOptions: z.array(z.array(z.string())),
  }),
  outputSchema: z.object({
    htmlContent: z.string(),
  }),
  execute: async ({ inputData, getInitData }) => {
    try {
      const { topic, projectType, industry } =
        getInitData<VisualMoodboardInput>()
      const {
        researchSummary,
        outputLanguage,
        images,
        colors,
        paletteOptions,
      } = inputData

      const systemPrompt = `You are a world-class art director and frontend engineer.
Your task is to generate a SINGLE-PAGE landscape visual moodboard as one robust HTML file with embedded CSS.

This must feel like a real moodboard sheet, not a generic report or article:
- One fixed 1600px x 1000px board.
- Full-bleed background based on the provided color palette.
- Asymmetric collage using 8-12 provided image URLs when available, with crops, overlays, masks, or editorial placement.
- Do not let one generic photo dominate the board. Use the palette/color fields as the main background and place images as intentional reference tiles.
- If an image appears unrelated to the project or visually broken, omit it and use a color/typography/shape tile instead.
- Large title, short mood statement, palette swatches, keywords, tone/style labels, and tiny source labels.
- In the upper-left corner, show 3 compact possible palette rows labeled as options. Each row must use the paletteOptions colors.
- Minimal copy, no long paragraphs. Use punchy labels and short phrases.
- Use the palette visibly as the sheet background, surfaces, borders, accents, and swatches.
- If an image looks like a UI screenshot or color palette, prioritize it as a primary visual reference.
- If there are too few usable images, compensate with larger color fields, typography samples, swatches, and shape blocks.

Technical constraints:
- The HTML must include @page { size: 1600px 1000px; margin: 0; }.
- html and body must be exactly 1600px x 1000px, margin: 0, overflow: hidden.
- The visible board must fit in exactly one page with no scroll and no content outside the board.
- Use CSS object-fit/object-position for image crops.
- Use system fonts only.
Do NOT include JavaScript, external scripts, tracking pixels, forms, or interactive network calls. This must be static HTML/CSS plus the provided image URLs.

Project Topic: ${topic}
Type: ${projectType || "General UI"}
Industry: ${industry || "Unknown"}
Color Palette (Use these!): ${colors.join(", ")}
Palette Options (show all of these in the upper-left corner):
${paletteOptions.map((palette, index) => `Option ${index + 1}: ${palette.join(", ")}`).join("\n")}
Output Language: ${outputLanguage}. Every visible word in the moodboard must be in ${outputLanguage}.

Research Context:
${researchSummary.slice(0, 3000)}

Available Images (You MUST use these as background images, img tags, or grid items):
${images.map((i) => `- URL: ${i.url} (Desc: ${i.description})`).join("\n")}

Output:
Provide ONLY the raw HTML code starting with <!DOCTYPE html>. Do not include markdown codeblocks (\`\`\`html) around it. Return the pure string.`

      const designResult = await writerAgent.generate(systemPrompt)

      let html = designResult.text
      // Post-process to remove markdown if any
      if (html.startsWith("```html")) {
        html = html.replace(/```html\n?/g, "").replace(/\n?```$/g, "")
      } else if (html.startsWith("```")) {
        html = html.replace(/```\n?/g, "").replace(/\n?```$/g, "")
      }

      return {
        htmlContent: html,
      }
    } catch (error) {
      console.error("[iterativeDesignStep] Error:", error)
      return {
        htmlContent:
          "<html><body><h1>Error generating design</h1></body></html>",
      }
    }
  },
})
