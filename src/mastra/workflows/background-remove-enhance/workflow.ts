import type { ToolExecutionContext } from "@mastra/core/tools"
import { createStep, createWorkflow } from "@mastra/core/workflows"
import z from "zod"
import { photoPipelineOperationSchema } from "../../agents/photos/tools/photo-pipeline"
import { photoPipelineTool } from "../../agents/photos/tools/photo-pipeline"
import { backgroundRemoverTool } from "../../agents/production/tools/background-remover"

const workflowErrorSchema = z.object({
  file: z.string(),
  error: z.string(),
})

export const backgroundRemoveEnhanceInputSchema = z.object({
  files: z.array(z.string()).min(1),
  operations: z.array(photoPipelineOperationSchema).min(1),
  model: z.enum(["small", "medium", "large"]).optional().default("medium"),
  outputFolder: z.string().optional(),
  outputSuffix: z.string().optional().default("__final"),
  emitWorkspaceEvent: z.boolean().optional().default(true),
})

export const backgroundRemoveEnhanceOutputSchema = z.object({
  success: z.boolean(),
  processed: z.number(),
  failed: z.number(),
  backgroundRemovedPaths: z.array(z.string()),
  finalOutputs: z.array(z.string()),
  errors: z.array(workflowErrorSchema),
})

const removeBackgroundStep = createStep({
  id: "remove-background-step",
  inputSchema: backgroundRemoveEnhanceInputSchema,
  outputSchema: z.object({
    backgroundRemovedPaths: z.array(z.string()),
    errors: z.array(workflowErrorSchema),
  }),
  execute: async ({ inputData, requestContext }) => {
    if (!backgroundRemoverTool.execute) {
      throw new Error("background-remover tool is not executable")
    }

    const result = await backgroundRemoverTool.execute(
      {
        files: inputData.files,
        model: inputData.model,
        emitWorkspaceEvent: false,
      },
      { requestContext } as ToolExecutionContext
    )

    if (!("results" in result) || !Array.isArray(result.results)) {
      throw new Error("Background removal returned an invalid result payload")
    }

    return {
      backgroundRemovedPaths: result.results.map((item) => item.outputPath),
      errors:
        "errors" in result && Array.isArray(result.errors) ? result.errors : [],
    }
  },
})

const enhanceBackgroundRemovedStep = createStep({
  id: "enhance-background-removed-step",
  inputSchema: z.object({
    backgroundRemovedPaths: z.array(z.string()),
    errors: z.array(workflowErrorSchema),
  }),
  outputSchema: backgroundRemoveEnhanceOutputSchema,
  execute: async ({ inputData, getInitData, requestContext }) => {
    const initData =
      getInitData<z.infer<typeof backgroundRemoveEnhanceInputSchema>>()

    if (inputData.backgroundRemovedPaths.length === 0) {
      return {
        success: false,
        processed: 0,
        failed: inputData.errors.length || initData.files.length,
        backgroundRemovedPaths: [],
        finalOutputs: [],
        errors: inputData.errors,
      }
    }

    if (!photoPipelineTool.execute) {
      throw new Error("photo-pipeline tool is not executable")
    }

    const result = await photoPipelineTool.execute(
      {
        files: inputData.backgroundRemovedPaths,
        operations: initData.operations,
        outputFolder: initData.outputFolder,
        outputSuffix: initData.outputSuffix,
        emitWorkspaceEvent: initData.emitWorkspaceEvent,
      },
      { requestContext } as ToolExecutionContext
    )

    if (!("results" in result) || !Array.isArray(result.results)) {
      throw new Error("Photo pipeline returned an invalid result payload")
    }

    return {
      success: "success" in result ? result.success : false,
      processed: "processed" in result ? result.processed : 0,
      failed:
        inputData.errors.length + ("failed" in result ? result.failed : 0),
      backgroundRemovedPaths: inputData.backgroundRemovedPaths,
      finalOutputs: result.results.map((item) => item.outputPath),
      errors: [
        ...inputData.errors,
        ...("errors" in result && Array.isArray(result.errors)
          ? result.errors
          : []),
      ],
    }
  },
})

export const backgroundRemoveEnhanceWorkflow = createWorkflow({
  id: "background-remove-enhance",
  inputSchema: backgroundRemoveEnhanceInputSchema,
  outputSchema: backgroundRemoveEnhanceOutputSchema,
})
  .then(removeBackgroundStep)
  .then(enhanceBackgroundRemovedStep)
  .commit()
