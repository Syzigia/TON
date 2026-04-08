"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

// ── Steps ─────────────────────────────────────────────────────────────────────

export const ONBOARDING_STEPS = [
  "create-project",
  "upload-files",
  "select-files",
  "chat-with-files",
  "complete",
] as const

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

// ── Persisted state ───────────────────────────────────────────────────────────

type OnboardingState = {
  completed: boolean
  currentStep: number
  dismissed: boolean
}

const DEFAULT_STATE: OnboardingState = {
  completed: false,
  currentStep: 0,
  dismissed: false,
}

const STORAGE_KEY = "ton-onboarding"

function loadState(): OnboardingState {
  if (typeof window === "undefined") return DEFAULT_STATE
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_STATE
    return { ...DEFAULT_STATE, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_STATE
  }
}

function saveState(state: OnboardingState) {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // storage full — ignore
  }
}

// ── Context value ─────────────────────────────────────────────────────────────

type OnboardingContextValue = {
  /** Whether the onboarding is active (not completed AND not dismissed) */
  active: boolean
  /** Current step index */
  currentStep: number
  /** Current step name */
  stepName: OnboardingStep
  /** Whether onboarding was fully completed */
  completed: boolean
  /** Advance to the next step. Auto-completes on the last step. */
  nextStep: () => void
  /** Go to a specific step by index */
  goToStep: (step: number) => void
  /** Dismiss onboarding without completing */
  dismiss: () => void
  /** Mark onboarding as completed */
  complete: () => void
  /** Reset onboarding to start (for the help manual) */
  reset: () => void
  /** Whether the help manual panel is open */
  manualOpen: boolean
  /** Toggle the help manual */
  setManualOpen: (open: boolean) => void
  /** Prompt suggested from the capabilities panel — consumed by the chat input */
  suggestedPrompt: string | null
  /** Set a suggested prompt (auto-fills into chat). Set null to clear. */
  setSuggestedPrompt: (prompt: string | null) => void
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null)

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useOnboarding() {
  const ctx = useContext(OnboardingContext)
  if (!ctx) {
    throw new Error("useOnboarding must be used within OnboardingProvider")
  }
  return ctx
}

/**
 * Safe version that returns null outside the provider — useful for components
 * that may render before the provider is mounted.
 */
export function useOnboardingSafe() {
  return useContext(OnboardingContext)
}

// ── Provider ──────────────────────────────────────────────────────────────────

export function OnboardingProvider({
  children,
  hasExistingProjects,
}: {
  children: React.ReactNode
  /** If the user already has projects, skip onboarding automatically */
  hasExistingProjects?: boolean
}) {
  const [state, setState] = useState<OnboardingState>(DEFAULT_STATE)
  const [manualOpen, setManualOpen] = useState(false)
  const [suggestedPrompt, setSuggestedPrompt] = useState<string | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const didHydrateRef = useRef(false)

  // Hydrate from localStorage on mount
  useEffect(() => {
    if (didHydrateRef.current) {
      return
    }

    didHydrateRef.current = true
    const persisted = loadState()
    const nextState =
      hasExistingProjects && !persisted.completed
        ? { ...persisted, completed: true }
        : persisted

    queueMicrotask(() => {
      if (hasExistingProjects && !persisted.completed) {
        saveState(nextState)
      }
      setState(nextState)
      setHydrated(true)
    })
  }, [hasExistingProjects])

  // Persist on every change (after hydration)
  useEffect(() => {
    if (hydrated) saveState(state)
  }, [state, hydrated])

  const nextStep = useCallback(() => {
    setState((prev) => {
      const next = prev.currentStep + 1
      if (next >= ONBOARDING_STEPS.length) {
        return { ...prev, completed: true, currentStep: next }
      }
      return { ...prev, currentStep: next }
    })
  }, [])

  const goToStep = useCallback((step: number) => {
    setState((prev) => ({ ...prev, currentStep: step }))
  }, [])

  const dismiss = useCallback(() => {
    setState((prev) => ({ ...prev, dismissed: true }))
  }, [])

  const complete = useCallback(() => {
    setState((prev) => ({ ...prev, completed: true }))
  }, [])

  const reset = useCallback(() => {
    setState({ ...DEFAULT_STATE })
  }, [])

  const value = useMemo<OnboardingContextValue>(() => {
    const active = hydrated && !state.completed && !state.dismissed
    const stepIndex = Math.min(
      state.currentStep,
      ONBOARDING_STEPS.length - 1
    )
    return {
      active,
      currentStep: stepIndex,
      stepName: ONBOARDING_STEPS[stepIndex],
      completed: state.completed,
      nextStep,
      goToStep,
      dismiss,
      complete,
      reset,
      manualOpen,
      setManualOpen,
      suggestedPrompt,
      setSuggestedPrompt,
    }
  }, [
    hydrated,
    state.completed,
    state.dismissed,
    state.currentStep,
    nextStep,
    goToStep,
    dismiss,
    complete,
    reset,
    manualOpen,
    setManualOpen,
    suggestedPrompt,
    setSuggestedPrompt,
  ])

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  )
}
