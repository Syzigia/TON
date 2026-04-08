import { adjustGrainTool } from "./tools/adjust-grain"
import { changeBrightnessTool } from "./tools/adjust-brightness"
import { changeContrastTool } from "./tools/adjust-contrast"
import { changeSaturationTool } from "./tools/adjust-saturation"
import { changeTemperatureTool } from "./tools/adjust-temperature"
import { changeTintTool } from "./tools/adjust-tint"
import { adjustVignetteTool } from "./tools/adjust-vignette"
import { applyBlurTool } from "./tools/apply-blur"
import { applyGrayscaleTool } from "./tools/apply-grayscale"
import { applyLutTool } from "./tools/apply-lut"
import { applyNegativeTool } from "./tools/apply-negative"
import { applySepiaTool } from "./tools/apply-sepia"
import { applySharpenTool } from "./tools/apply-sharpen"
import { applyThresholdTool } from "./tools/apply-threshold"
import { blurredPhotosDetectorTool } from "./tools/blurred-photos-detector"
import { changeGammaTool } from "./tools/change-gamma"
import { detectEdgesTool } from "./tools/detect-edges"
import { photoPipelineTool } from "./tools/photo-pipeline"
import { recoverHighlightsTool } from "./tools/recover-highlights"
import { recoverShadowsTool } from "./tools/recover-shadows"

export const photosToolCatalog = {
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
}
