import { coordinatorRoutingDataset } from "./coordinator-routing.dataset"
import {
  inferDelegationIntentsFromPrompt,
  shouldRequireBrandManual,
} from "../agents/coordinator/intent-detection"
import {
  extractWorkspacePathMatches,
  classifyPathKind,
  normalizePromptForMatching,
  normalizeText,
} from "../agents/coordinator/path-analysis"
import {
  registerDelegationIntentProgress,
  validateDelegationOrder,
} from "../agents/coordinator/delegation-policy"
import {
  registerDelegationOutputs,
  touchRun,
} from "../agents/coordinator/run-state-store"
import { backgroundRemoveEnhanceTool } from "../agents/coordinator/tools/background-remove-enhance"
import { getToolSemantics } from "../tools/tool-semantics"

function predictAgents(prompt: string): string[] {
  const normalized = normalizeText(normalizePromptForMatching(prompt))
  const intents = inferDelegationIntentsFromPrompt(normalized)
  const predicted = new Set<string>()

  if (shouldRequireBrandManual(normalized)) {
    return ["brand-manual-agent"]
  }

  if (intents.includes("backgroundRemoval")) {
    predicted.add("production-agent")
  }
  if (intents.includes("photoEnhancement")) {
    predicted.add("photos-agent")
  }
  if (intents.includes("audioVideoProcessing")) {
    predicted.add("audio-video-agent")
  }

  const kinds = new Set(
    extractWorkspacePathMatches(normalized).map((path) =>
      classifyPathKind(path)
    )
  )

  if (
    predicted.size === 0 &&
    (kinds.has("pdf") ||
      /\bpdf\b|merge|split|compress|metadata|extract text|pdf to images|images to pdf/i.test(
        normalized
      ))
  ) {
    predicted.add("pdf-agent")
  }

  if (
    predicted.size === 0 &&
    /\bresearch\b|investiga|tendencias|topic|report|trends|moodboard|referencias\s+visuales|inspiraci[oÃ³]n\s+visual/i.test(
      normalized
    )
  ) {
    predicted.add("creative-agent")
  }

  if (
    predicted.size === 0 &&
    /\bresize\b|vectorize|convert|watermark|webp|enhanc/i.test(normalized)
  ) {
    predicted.add("production-agent")
  }

  return [...predicted]
}

function assertRoutingDataset() {
  const failures: string[] = []

  for (const item of coordinatorRoutingDataset) {
    const predicted = predictAgents(item.prompt)
    const expected = item.expectedAgents.join(" -> ")
    const actual = predicted.join(" -> ")

    if (
      predicted.length !== item.expectedAgents.length ||
      predicted.some((agent, index) => agent !== item.expectedAgents[index])
    ) {
      failures.push(
        `[routing] ${item.id}: expected "${expected}" but got "${actual || "none"}"`
      )
    }
  }

  return failures
}

function assertSequentialNoRepeat() {
  const failures: string[] = []
  const runId = "eval-mixed-image-sequence"
  const prompt = "remove background and then enhance contrast on hero-shot.png"

  touchRun(runId)

  const first = validateDelegationOrder({
    runId,
    primitiveId: "production-agent",
    prompt,
  })
  if (!first.proceed) {
    failures.push("[sequence] production-agent should be allowed first")
  }

  registerDelegationOutputs(runId, ["backgroundRemoved/hero-shot.png"])
  registerDelegationIntentProgress({
    runId,
    primitiveId: "production-agent",
    prompt,
    outputPaths: ["backgroundRemoved/hero-shot.png"],
    hasNewOutputs: true,
  })

  const second = validateDelegationOrder({
    runId,
    primitiveId: "photos-agent",
    prompt: "enhance contrast on backgroundRemoved/hero-shot.png",
  })
  if (!second.proceed) {
    failures.push(
      "[sequence] photos-agent should be allowed after background removal"
    )
  }

  const repeated = validateDelegationOrder({
    runId,
    primitiveId: "production-agent",
    prompt,
  })
  if (repeated.proceed) {
    failures.push(
      "[sequence] repeated production-agent delegation should be blocked"
    )
  }

  return failures
}

function assertComposedImageWorkflowRegistration() {
  const failures: string[] = []
  const semantics = getToolSemantics(backgroundRemoveEnhanceTool.id ?? "")

  if (backgroundRemoveEnhanceTool.id !== "background-remove-enhance") {
    failures.push("[composed-tool] unexpected coordinator tool id")
  }

  if (!semantics) {
    failures.push("[composed-tool] tool semantics were not registered")
    return failures
  }

  if (semantics.runtimeProfile !== "workflow") {
    failures.push("[composed-tool] runtime profile should be workflow")
  }

  if (!semantics.supportsSuppressIntermediateEvents) {
    failures.push(
      "[composed-tool] tool should suppress intermediate events by default"
    )
  }

  return failures
}

function assertCreativeMoodboardDelegationAllowed() {
  const failures: string[] = []
  const runId = "eval-creative-moodboard"
  const prompt =
    "crea un moodboard visual con referencias, tendencias y paleta de color para una app fintech B2B"

  touchRun(runId)

  const creative = validateDelegationOrder({
    runId,
    primitiveId: "creative-agent",
    prompt,
  })
  if (!creative.proceed) {
    failures.push(
      `[creative] moodboard delegation should be allowed, rejected with: ${creative.rejectionReason ?? "unknown"}`
    )
  }

  return failures
}

function assertCreativeAnalysisNoRepeat() {
  const failures: string[] = []
  const runId = "eval-creative-typography-analysis"
  const prompt =
    "identifica la tipografia de moodboard-restaurante-lujo.pdf y sugiere fuentes similares"

  touchRun(runId)

  const first = validateDelegationOrder({
    runId,
    primitiveId: "creative-agent",
    prompt,
  })
  if (!first.proceed) {
    failures.push(
      `[creative] typography analysis should be allowed first, rejected with: ${first.rejectionReason ?? "unknown"}`
    )
  }

  registerDelegationIntentProgress({
    runId,
    primitiveId: "creative-agent",
    prompt,
    outputPaths: [],
    hasNewOutputs: true,
  })

  const repeated = validateDelegationOrder({
    runId,
    primitiveId: "creative-agent",
    prompt,
  })
  if (repeated.proceed) {
    failures.push(
      "[creative] repeated typography analysis delegation should be blocked"
    )
  }

  return failures
}

export async function runCoordinatorRoutingSpec() {
  const failures = [
    ...assertRoutingDataset(),
    ...assertSequentialNoRepeat(),
    ...assertComposedImageWorkflowRegistration(),
    ...assertCreativeMoodboardDelegationAllowed(),
    ...assertCreativeAnalysisNoRepeat(),
  ]

  if (failures.length > 0) {
    console.error("Coordinator routing eval failed:")
    for (const failure of failures) {
      console.error(`- ${failure}`)
    }
    process.exitCode = 1
    return
  }

  console.log(
    `Coordinator routing eval passed (${coordinatorRoutingDataset.length} routing cases + 4 coordinator regressions).`
  )
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  void runCoordinatorRoutingSpec()
}
