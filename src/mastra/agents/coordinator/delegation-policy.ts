import {
  inferDelegationIntentsFromPrompt,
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
  getOrCreateRunState,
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
  const outputPaths = (params.outputPaths ?? []).map(normalizePath).filter(Boolean)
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
  return (
    left.primitiveId === right.primitiveId &&
    left.intents.length === right.intents.length &&
    left.intents.every((intent, index) => intent === right.intents[index]) &&
    left.paths.length === right.paths.length &&
    left.paths.every((path, index) => path === right.paths[index])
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
  const state = getOrCreateRunState(runId)
  const normalizedPrompt = normalizeText(normalizePromptForMatching(prompt))
  const promptPaths = extractWorkspacePathMatches(normalizedPrompt)
  const promptKinds = new Set(promptPaths.map(classifyPathKind))

  if (
    primitiveId !== "production-agent" &&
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
    shouldRequirePhotoEnhancement(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "Photo enhancement capability belongs to photos-agent. Delegate enhancement steps to photos-agent.",
    }
  }

  if (
    primitiveId === "photos-agent" &&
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

  if (
    primitiveId === "photos-agent" &&
    state.requiredIntents.backgroundRemoval &&
    !state.completedIntents.backgroundRemoval &&
    shouldRequireBackgroundRemoval(normalizedPrompt)
  ) {
    return {
      proceed: false,
      rejectionReason:
        "This delegation still includes background removal, which must be executed by production-agent.",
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
  resultText?: string
  hasNewOutputs?: boolean
}) {
  const { runId, primitiveId, prompt, outputPaths, resultText } = params
  const state = getOrCreateRunState(runId)
  const before = { ...state.completedIntents }
  const combinedText = normalizeText(`${prompt}\n${resultText ?? ""}`)

  if (
    primitiveId === "production-agent" &&
    (shouldRequireBackgroundRemoval(combinedText) ||
      outputPaths.some((path) =>
        normalizePath(path).toLowerCase().startsWith("backgroundremoved/")
      ))
  ) {
    state.completedIntents.backgroundRemoval = true
  }

  if (
    primitiveId === "photos-agent" &&
    (shouldRequirePhotoEnhancement(combinedText) ||
      outputPaths.some((path) => {
        const normalized = normalizePath(path).toLowerCase()
        return (
          normalized.includes("__final") ||
          normalized.startsWith("contrast_adjustment/") ||
          normalized.startsWith("brightness_adjustment/") ||
          normalized.startsWith("saturation_adjustment/") ||
          normalized.startsWith("temperature_adjustment/") ||
          normalized.startsWith("sharpen/")
        )
      }))
  ) {
    state.completedIntents.photoEnhancement = true
  }

  if (
    primitiveId === "audio-video-agent" &&
    (shouldRequireAudioVideoProcessing(combinedText) ||
      outputPaths.some((path) => {
        const kind = classifyPathKind(path)
        return kind === "audio" || kind === "video" || kind === "text"
      }))
  ) {
    state.completedIntents.audioVideoProcessing = true
  }

  const fingerprint = buildDelegationFingerprint({
    primitiveId,
    prompt,
    outputPaths,
  })

  if (fingerprint) {
    updateRecentSuccessfulDelegations(runId, fingerprint)
  }

  const hasIntentProgress =
    before.backgroundRemoval !== state.completedIntents.backgroundRemoval ||
    before.photoEnhancement !== state.completedIntents.photoEnhancement ||
    before.audioVideoProcessing !== state.completedIntents.audioVideoProcessing

  setConsecutiveStalledDelegations(
    runId,
    !params.hasNewOutputs && !hasIntentProgress
  )

  return { hasIntentProgress }
}
