const EPHEMERAL_CONTEXT_START =
  /\n\n(?:Selected file:|Selected files \(\d+\):|Execution context:)[\s\S]*$/i

export const EXECUTION_CONTEXT_HEADER = "Execution context:"

export function stripEphemeralContext(text: string): string {
  return text.replace(EPHEMERAL_CONTEXT_START, "").trimEnd()
}

export function appendEphemeralContext(
  text: string,
  contextBlock: string | null | undefined
): string {
  const baseText = stripEphemeralContext(text)
  if (!contextBlock) {
    return baseText
  }

  return `${baseText}\n\n${contextBlock}`.trim()
}
