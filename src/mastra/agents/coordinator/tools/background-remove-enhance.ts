import { createTool, type ToolExecutionContext } from "@mastra/core/tools"

import {
  backgroundRemoveEnhanceInputSchema,
  backgroundRemoveEnhanceOutputSchema,
} from "@/src/mastra/workflows/background-remove-enhance/workflow"

export const backgroundRemoveEnhanceTool = createTool({
  id: "background-remove-enhance",
  description: `Run the common cross-domain image sequence in one workflow: remove background first, then apply photo enhancements to the generated transparent output.

Use this when the same image needs background removal plus one or more photo adjustments and the user expects a single final deliverable.`,
  inputSchema: backgroundRemoveEnhanceInputSchema,
  outputSchema: backgroundRemoveEnhanceOutputSchema,
  execute: async (input, context?: ToolExecutionContext) => {
    const mastra = context?.mastra
    if (!mastra) {
      return {
        success: false,
        processed: 0,
        failed: input.files.length,
        backgroundRemovedPaths: [],
        finalOutputs: [],
        errors: [
          {
            file: input.files.join(", "),
            error: "Mastra instance not available in tool context.",
          },
        ],
      }
    }

    const workflow = mastra.getWorkflow("backgroundRemoveEnhanceWorkflow")
    const run = await workflow.createRun()
    const result = await run.start({
      inputData: input,
      requestContext: context?.requestContext,
    })

    if (result.status === "success") {
      return result.result
    }

    if (result.status === "failed") {
      return {
        success: false,
        processed: 0,
        failed: input.files.length,
        backgroundRemovedPaths: [],
        finalOutputs: [],
        errors: [
          {
            file: input.files.join(", "),
            error: result.error.message,
          },
        ],
      }
    }

    return {
      success: false,
      processed: 0,
      failed: input.files.length,
      backgroundRemovedPaths: [],
      finalOutputs: [],
      errors: [
        {
          file: input.files.join(", "),
          error: `Unexpected workflow status: ${result.status}`,
        },
      ],
    }
  },
})
