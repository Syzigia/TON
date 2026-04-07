const WORKSPACE_PATH_REGEX =
  /(?:[a-zA-Z0-9 _.-]+\/)*[a-zA-Z0-9 _.-]+\.[a-zA-Z0-9]{2,8}/g

function normalizePath(path: string): string {
  return path
    .replace(/^\.?\//, "")
    .replace(/^\/+/, "")
    .trim()
}

function collectPathsFromObject(value: unknown, out: Set<string>) {
  if (!value) return

  if (typeof value === "string") {
    const candidate = normalizePath(value)
    if (WORKSPACE_PATH_REGEX.test(candidate)) {
      out.add(candidate)
    }
    WORKSPACE_PATH_REGEX.lastIndex = 0
    return
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectPathsFromObject(item, out)
    }
    return
  }

  if (typeof value !== "object") {
    return
  }

  const record = value as Record<string, unknown>
  for (const [key, child] of Object.entries(record)) {
    const lowered = key.toLowerCase()
    if (
      lowered === "output" ||
      lowered === "outputpath" ||
      lowered === "path" ||
      lowered === "file"
    ) {
      collectPathsFromObject(child, out)
      continue
    }

    collectPathsFromObject(child, out)
  }
}

export function extractWorkspacePathsFromDelegationResult(
  result: unknown,
  max = 4
): string[] {
  const found = new Set<string>()
  collectPathsFromObject(result, found)

  if (found.size === 0) {
    const serialized = JSON.stringify(result ?? "")
    const matches = serialized.match(WORKSPACE_PATH_REGEX) ?? []
    for (const match of matches) {
      const normalized = normalizePath(match)
      if (normalized) found.add(normalized)
    }
  }

  const unique = Array.from(found).filter(Boolean)
  return unique.slice(0, max)
}

export const coordinatorOrchestrationInstructions = `
## Orchestration protocol (all domains)

You are a SUPERVISOR agent. For multi-step requests, build and execute an internal plan across specialists.

### Execution modes
- transform (default): apply multiple operations in sequence and return ONE final result per source file.
- variants: create multiple alternatives from the same original file ONLY when explicitly requested.

Use variants ONLY if the user clearly asks for versions ("versiones", "variantes", "opciones", "A/B", "3 propuestas").
Otherwise use transform mode.

### Plan and execution rules
1. Build a short internal plan before delegating.
2. Execute steps in dependency order.
3. When a step returns an output path, use that exact output path as input for the next dependent step.
4. Never restart the next step from the original file unless the user asked for variants.
5. If the request has independent branches (for example image + audio tasks), you may run branches independently, then provide one consolidated final response.
6. Prefer domain pipeline tools when available for sequential edits over the same file (for example photo-pipeline, audio-pipeline).

### Result shaping rules
- For transform mode, avoid creating separate final outputs for each intermediate operation.
- Surface only final deliverables in your final response.
- Intermediates may exist during processing, but they are not the requested result unless the user asks to keep them.

### Output location rules
- If user specifies destination folder, pass it exactly.
- If user does not specify destination folder, default to workspace root-level destination naming (do NOT force an "output/" folder).
- Never invent absolute paths.

### Event visibility rules
- For intermediate steps in a transform pipeline, prefer emitWorkspaceEvent=false when the tool supports it.
- Emit workspace events for final outputs with emitWorkspaceEvent=true so the user sees only requested final artifacts.
`
