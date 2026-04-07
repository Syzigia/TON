import { Agent } from "@mastra/core/agent"
import { ToolCallFilter, TokenLimiterProcessor } from "@mastra/core/processors"
import { gpt54MiniModelId } from "../../models/azure-openai"
import { agentMemory } from "../../memory"
import { blurredPhotosDetectorTool } from "./tools/blurred-photos-detector"
import { changeBrightnessTool } from "./tools/adjust-brightness"
import { changeContrastTool } from "./tools/adjust-contrast"
import { changeGammaTool } from "./tools/change-gamma"
import { changeTemperatureTool } from "./tools/adjust-temperature"
import { changeTintTool } from "./tools/adjust-tint"
import { changeSaturationTool } from "./tools/adjust-saturation"
import { adjustVignetteTool } from "./tools/adjust-vignette"
import { adjustGrainTool } from "./tools/adjust-grain"
import { applyGrayscaleTool } from "./tools/apply-grayscale"
import { applySepiaTool } from "./tools/apply-sepia"
import { applyNegativeTool } from "./tools/apply-negative"
import { applyThresholdTool } from "./tools/apply-threshold"
import { recoverHighlightsTool } from "./tools/recover-highlights"
import { recoverShadowsTool } from "./tools/recover-shadows"
import { applySharpenTool } from "./tools/apply-sharpen"
import { applyBlurTool } from "./tools/apply-blur"
import { detectEdgesTool } from "./tools/detect-edges"
import { applyLutTool } from "./tools/apply-lut"
import { photoPipelineTool } from "./tools/photo-pipeline"
import { getWorkspace } from "../../workspace/context"
import { createSubAgentLogging } from "../../lib/agent-step-logger"

const photosPrimaryModel =
  process.env.PHOTOS_AGENT_MODEL?.trim() || gpt54MiniModelId
const photosFallbackModel =
  process.env.PHOTOS_AGENT_FALLBACK_MODEL?.trim() || gpt54MiniModelId

export const photosAgent = new Agent({
  id: "photos-agent",
  name: "Photos Agent",
  description:
    "Photo editing specialist: color grading, filters, LUT, brightness/contrast, sharpen/blur, edge detection, and batch photo adjustments.",
  instructions: `You are a photo editing specialist. Apply photo adjustments using your available tools.

## Default values — use these when the user gives direction but no specific number:
- Brightness: "brighter"/"más brillante" → increase=true 20%. "darker"/"más oscuro" → increase=false 20%.
- Contrast: "more contrast"/"más contraste" → +40. "less contrast"/"menos contraste" → -40.
- Temperature: "warmer"/"más cálido" → +30. "cooler"/"más frío" → -30.
- Tint: "magenta" → -30. "green"/"verde" → +30.
- Saturation: "more vivid"/"más vivo" → 130. "more muted"/"más apagado" → 70.
- Vignette: default intensity 50 (soft).
- Grain: default intensity 40 (subtle).
- Sharpen: default sigma 1.0.
- Blur: default sigma 3.0.
- Shadow recovery: default 45 (moderate).
- Highlight recovery: default 45 (moderate).
- Gamma: default "srgb".
- Threshold: default 128.
- Edge detection: default direction "combined", sensitivity 0.

## Rules
- Only ask the user for specific values when the request is genuinely ambiguous (e.g., "adjust the photo" with no direction at all)
- Grayscale, sepia, negative, LUT need no parameters beyond file paths — just call the tool
- Batch all files in a single tool call
- If a file path fails, search the workspace first before asking the user
- Process up to 5 files in parallel per tool
- If a batch returns partial results with remaining files, call the same tool again with only the remaining files
- Present a final combined summary after all batches complete
- If user asks to find/list/discover files as part of an edit request, do discovery and then execute tools in the same run (do not stop at listing)
- For LUT requests without explicit paths: discover .cube files and target images first, then call apply-lut with concrete file arrays
- Never claim LUT processing is unavailable when apply-lut exists; execute apply-lut once paths are resolved
- When a request asks for 2 or more adjustments on the same source image, prefer photo-pipeline so the edits are sequential and the final result is a single output
- Use individual tools when the user explicitly asks for variants/options/versions
- For photo-pipeline operations, map intent to operation types: brightness, contrast, saturation, temperature, tint, sharpen, blur, gamma, recover-highlights, recover-shadows, vignette, grain, grayscale, sepia, negative, threshold
`,
  model: [
    { model: photosPrimaryModel, maxRetries: 1 },
    { model: photosFallbackModel, maxRetries: 1 },
  ],
  workspace: ({ requestContext }) => getWorkspace({ requestContext }),
  tools: {
    blurredPhotosDetectorTool,
    changeBrightnessTool,
    changeContrastTool,
    changeTemperatureTool,
    changeTintTool,
    changeSaturationTool,
    adjustVignetteTool,
    adjustGrainTool,
    applyGrayscaleTool,
    applySepiaTool,
    applyNegativeTool,
    applyThresholdTool,
    changeGammaTool,
    recoverHighlightsTool,
    recoverShadowsTool,
    applySharpenTool,
    applyBlurTool,
    detectEdgesTool,
    applyLutTool,
    photoPipelineTool,
  },
  inputProcessors: [new ToolCallFilter(), new TokenLimiterProcessor(120_000)],
  defaultOptions: {
    ...createSubAgentLogging("photosAgent", "gpt-5.4-mini"),
  },
  memory: agentMemory,
})
