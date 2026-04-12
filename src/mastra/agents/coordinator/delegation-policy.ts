import {
  inferDelegationIntentsFromPrompt,
  shouldRequireBrandManual,
  shouldRequireAudioVideoProcessing,
  shouldRequireBackgroundRemoval,
  shouldRequirePhotoEnhancement,
} from "./intent-detection"
import {
  classifyPathKind,
  extractWorkspacePathMatches,
  normalizePath,
  normalizePromptForMatching,
  normalizeText,
} from "./path-analysis"
import {
  type DelegationFingerprint,
  getRecentSuccessfulDelegations,
  setConsecutiveStalledDelegations,
  updateRecentSuccessfulDelegations,
} from "./run-state-store"

function buildDelegationFingerprint(params: {
  primitiveId: string
  prompt: string
  outputPaths?: string[]
}): DelegationFingerprint | null {
  const normalizedPrompt = normalizeText(
    normalizePromptForMatching(params.prompt)
  )
  const promptPaths = extractWorkspacePathMatches(normalizedPrompt)
  const outputPaths = (params.outputPaths ?? [])
    .map(normalizePath)
    .filter(Boolean)
  const paths = Array.from(new Set([...promptPaths, ...outputPaths])).sort()
  const intents = Array.from(
    new Set(inferDelegationIntentsFromPrompt(normalizedPrompt))
  ).sort()

  if (paths.length === 0 || intents.length === 0) {
    return null
  }

  return {
    primitiveId: params.primitiveId,
    intents,
    paths,
  }
}

function sameFingerprint(
  left: DelegationFingerprint,
  right: DelegationFingerprint
): boolean {
  const leftPaths = new Set(left.paths)
  const rightPaths = new Set(right.paths)
  const exactPathMatch =
    left.paths.length === right.paths.length &&
    left.paths.every((path, index) => path === right.paths[index])
  const completedDelegationCoversRequestedPaths = right.paths.every((path) =>
    leftPaths.has(path)
  )
  const requestedDelegationCoversCompletedPaths = left.paths.every((path) =>
    rightPaths.has(path)
  )

  return (
    left.primitiveId === right.primitiveId &&
    left.intents.length === right.intents.length &&
    left.intents.every((intent, index) => intent === right.intents[index]) &&
    (exactPathMatch ||
      completedDelegationCoversRequestedPaths ||
      requestedDelegationCoversCompletedPaths)
  )
}

function findRepeatedSuccessfulDelegation(params: {
  runId: string
  primitiveId: string
  prompt: string
}) {
  const fingerprint = buildDelegationFingerprint(params)
  if (!fingerprint) {
    return null
  }

  return (
    getRecentSuccessfulDelegations(params.runId).find((existing) =>
      sameFingerprint(existing, fingerprint)
    ) ?? null
  )
}

export function validateDelegationOrder(params: {
  runId: string
  primitiveId: string
  prompt: string
}): { proceed: boolean; rejectionReason?: string } {
  const { runId, primitiveId, prompt } = params
  const normalizedPrompt = normalizeText(normalizePromptForMatching(prompt))
  const promptPaths = extractWorkspacePathMatches(normalizedPrompt)
  const promptKinds = new Set(promptPaths.map(classifyPathKind))

  if (
    primitiveId !== "brand-manual-agent" &&
    primitiveId !== "brandManualAgent" &&
    shouldRequireBrandManual(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Brand manual generation belongs to brand-manual-agent. Delegate brand books, brand guides, and manual de marca requests to brand-manual-agent.",
    }
  }

  if (
    primitiveId !== "production-agent" &&
    primitiveId !== "productionAgent" &&
    shouldRequireBackgroundRemoval(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Background removal capability belongs to production-agent. Delegate this step to production-agent.",
    }
  }

  if (
    primitiveId !== "audio-video-agent" &&
    primitiveId !== "audioVideoAgent" &&
    shouldRequireAudioVideoProcessing(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Audio/video processing capability belongs to audio-video-agent. Delegate silence removal, normalization, transcription, and highlight extraction to audio-video-agent.",
    }
  }

  if (
    primitiveId !== "photos-agent" &&
    primitiveId !== "photosAgent" &&
    primitiveId !== "brand-manual-agent" &&
    primitiveId !== "brandManualAgent" &&
    !(
      (primitiveId === "production-agent" ||
        primitiveId === "productionAgent") &&
      shouldRequireBackgroundRemoval(normalizedPrompt)
    ) &&
    shouldRequirePhotoEnhancement(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Photo enhancement capability belongs to photos-agent. Delegate enhancement steps to photos-agent.",
    }
  }

  if (
    (primitiveId === "photos-agent" || primitiveId === "photosAgent") &&
    Array.from(promptKinds).some(
      (kind) => kind === "audio" || kind === "video" || kind === "pdf"
    )
  ) {
    return {
      proceed: false,
      rejectionReason:
        "photos-agent only handles image files. This prompt references non-image media and must be delegated to the appropriate specialist.",
    }
  }

  const repeatedDelegation = findRepeatedSuccessfulDelegation({
    runId,
    primitiveId,
    prompt,
  })

  if (repeatedDelegation) {
    return {
      proceed: false,
      rejectionReason:
        `This exact ${primitiveId} delegation was already completed for ` +
        `${repeatedDelegation.paths.join(", ")}. Do not repeat completed intents in the same run.`,
    }
  }

  return { proceed: true }
}

export function registerDelegationIntentProgress(params: {
  runId: string
  primitiveId: string
  prompt: string
  outputPaths: string[]
  hasNewOutputs?: boolean
}) {
  const fingerprint = buildDelegationFingerprint({
    primitiveId: params.primitiveId,
    prompt: params.prompt,
    outputPaths: params.outputPaths,
  })

  if (fingerprint) {
    updateRecentSuccessfulDelegations(params.runId, fingerprint)
  }

  setConsecutiveStalledDelegations(params.runId, !params.hasNewOutputs)
}
