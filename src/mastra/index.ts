import { Mastra } from "@mastra/core"
import { productionAgent } from "./agents/production"
import { coordinatorAgent } from "./agents/coordinator"
import { sharedStore } from "./memory"
import { MultiResourceAzureGateway } from "./models/multi-resource-azure-gateway"
import {
  azureApiKey,
  azureApiVersion,
  azureDirectApiKey,
  azureGatewayDeployments,
  azureResourceName,
  gpt53ChatDeployment,
  gpt54NanoDeployment,
  normalizedAzureDirectBaseUrl,
} from "./models/azure-openai"
import { photosAgent } from "./agents/photos"
import { pdfAgent } from "./agents/pdf"
import { creativeAgent } from "./agents/creative"
import { audioVideoAgent } from "./agents/audio-video"
import { brandManualAgent } from "./agents/brand-manual"
import { searchTrending } from "./workflows/trending-research/workflow"
import {
  projectExamplesAgent,
  visualInspirationAgent,
  industryShowcaseAgent,
  creativeDirectionsAgent,
} from "./workflows/trending-research/agent"
import { trendingResearchReportWorkflow } from "./workflows/trending-research-report/workflow"
import { backgroundRemoveEnhanceWorkflow } from "./workflows/background-remove-enhance/workflow"
import { writerAgent } from "./workflows/trending-research-report/agent"
import { brandManualPlannerAgent } from "./workflows/brand-manual/agent"
import { brandManualWorkflow } from "./workflows/brand-manual/workflow"
import { visualMoodboardWorkflow } from "./workflows/visual-moodboard/workflow"
import {
  CloudExporter,
  DefaultExporter,
  Observability,
  SensitiveDataFilter,
} from "@mastra/observability"

const directOverrides = normalizedAzureDirectBaseUrl
  ? {
      [gpt53ChatDeployment]: {
        baseURL: normalizedAzureDirectBaseUrl,
        apiKey: azureDirectApiKey,
      },
      [gpt54NanoDeployment]: {
        baseURL: normalizedAzureDirectBaseUrl,
        apiKey: azureDirectApiKey,
      },
    }
  : undefined

const observability = new Observability({
  configs: {
    default: {
      serviceName: "test-mastra",
      exporters: [
        new DefaultExporter(),
        ...(process.env.MASTRA_OBSERVABILITY_TOKEN
          ? [
              new CloudExporter({
                accessToken: process.env.MASTRA_OBSERVABILITY_TOKEN,
              }),
            ]
          : []),
      ],
      spanOutputProcessors: [new SensitiveDataFilter()],
      requestContextKeys: ["userId", "projectId", "s3Prefix"],
    },
  },
})

export const mastra = new Mastra({
  agents: {
    productionAgent,
    coordinatorAgent,
    photosAgent,
    pdfAgent,
    projectExamplesAgent,
    visualInspirationAgent,
    industryShowcaseAgent,
    creativeDirectionsAgent,
    writerAgent,
    brandManualPlannerAgent,
    creativeAgent,
    brandManualAgent,
    audioVideoAgent,
  },
  workflows: {
    searchTrending,
    trendingResearchReportWorkflow,
    backgroundRemoveEnhanceWorkflow,
    brandManualWorkflow,
    visualMoodboardWorkflow,
  },
  gateways: {
    azureOpenAI: new MultiResourceAzureGateway({
      defaultResourceName: azureResourceName,
      defaultApiKey: azureApiKey,
      apiVersion: azureApiVersion,
      deployments: azureGatewayDeployments,
      overrides: directOverrides,
    }),
  },
  storage: sharedStore,
  observability,
})
